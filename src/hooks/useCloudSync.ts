import { useEffect, useState, useCallback, useRef } from 'react';
import {
  useGuideStore,
  upsertCollaboratorEntry,
} from '../store/useGuideStore';
import {
  useAuthStore,
  ADMIN_DEFAULT_FIREBASE_DB_URL,
  ADMIN_USER_ID,
} from '../store/useAuthStore';
import { PRESET_COVERS } from '../services/imageUtils';
import { publishPublicReadOnlyGuide } from '../services/publicShare';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

/**
 * 單一專案共編雙向同步引擎（走 /shared_rooms/<roomId>.json 專用共編池）
 * - 隱藏內建共編通道網址（一般會員與訪客在設定中看不到 admin 的 Firebase 網址）
 * - 雲端空間自動瘦身保護：非 admin 帳號推播至 /shared_rooms/ 時，若封面為大型 Base64 圖片則自動替換為輕量網址，使單一房間僅占 ~4KB
 * - 支援自動推播與定期/視窗聚焦自動拉取旅伴更新
 */
export const useCloudSync = (localBuildTime: string) => {
  const activeView = useGuideStore((s) => s.activeView);
  const currentProjectId = useGuideStore((s) => s.currentProjectId);
  const firebaseDbUrl = useGuideStore((s) => s.firebaseDbUrl);
  const firebaseRoomId = useGuideStore((s) => s.firebaseRoomId);
  const isCoEditing = useGuideStore((s) => s.isCoEditing);
  const coverUrl = useGuideStore((s) => s.coverUrl);
  const projects = useGuideStore((s) => s.projects);
  const buildTime = useGuideStore((s) => s.buildTime);
  const importFromJSON = useGuideStore((s) => s.importFromJSON);
  const getSnapshot = useGuideStore((s) => s.getSnapshot);
  const removeSharedProjectDeletedByOwner = useGuideStore(
    (s) => s.removeSharedProjectDeletedByOwner
  );

  const currentUser = useAuthStore((s) => s.currentUser);
  const logout = useAuthStore((s) => s.logout);
  const currentProjectMeta = projects.find((p) => p.id === currentProjectId);
  const isCollaboratorOrGuest = Boolean(
    currentProjectMeta?.isSharedWithMe || currentUser?.role === 'guest'
  );
  const isCoEditActive = Boolean(
    isCoEditing || currentProjectMeta?.isCoEditing || isCollaboratorOrGuest
  );

  const [status, setStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [lastEditor, setLastEditor] = useState<string>('');
  const [message, setMessage] = useState<string>('已連線至共編頻道');

  const lastPushedBuildTimeRef = useRef<string>(buildTime || localBuildTime);
  const lastProjectKeyRef = useRef<string>('');
  const lastPushedCoverRef = useRef<string>(coverUrl || '');
  const isApplyingCloudRef = useRef<boolean>(false);
  const isPushingRef = useRef<boolean>(false);

  const parseTimestampMs = (iso?: string | null): number => {
    if (!iso) return 0;
    const ms = new Date(iso).getTime();
    return isNaN(ms) ? 0 : ms;
  };

  // 切換專案或房間時，同步將基準時間戳重設為該專案實際的 buildTime，避免殘留上一個專案的舊時間戳
  useEffect(() => {
    const projectKey = `${currentProjectId || ''}::${firebaseRoomId || ''}`;
    if (projectKey !== lastProjectKeyRef.current) {
      lastProjectKeyRef.current = projectKey;
      const storeState = useGuideStore.getState();
      lastPushedBuildTimeRef.current = storeState.buildTime || '';
      lastPushedCoverRef.current = storeState.coverUrl || '';
    }
  }, [currentProjectId, firebaseRoomId]);

  const getEndpoint = useCallback(() => {
    const roomId = (firebaseRoomId || currentProjectId || '').trim();
    if (!roomId) return null;
    // 若使用者有自訂自己的 Firebase 則優先使用；否則自動走內建隱藏的 /shared_rooms/ 共編通道
    let base = (firebaseDbUrl || ADMIN_DEFAULT_FIREBASE_DB_URL).trim();
    if (!base.endsWith('/')) base += '/';
    return `${base}shared_rooms/${encodeURIComponent(roomId)}.json`;
  }, [firebaseDbUrl, firebaseRoomId, currentProjectId]);

  const pushToCloud = useCallback(async () => {
    const endpoint = getEndpoint();
    if (!endpoint) return false;
    isPushingRef.current = true;
    setStatus('syncing');
    try {
      const currentState = getSnapshot();
      const snapshotBuildTimeBeforePush = useGuideStore.getState().buildTime || '';
      const isAdmin = currentUser?.userId === ADMIN_USER_ID;

      // 空間保護：壓縮後的本機封面照 (<= 180KB) 完整保留同步給所有共編者；僅攔截未壓縮的巨型 Base64 圖片
      const safeCoverUrl =
        !isAdmin &&
        currentState.coverUrl &&
        currentState.coverUrl.startsWith('data:image/') &&
        currentState.coverUrl.length > 240000
          ? PRESET_COVERS[0]
          : currentState.coverUrl;

      const resolvedOwnerId = currentState.ownerId || currentUser?.userId || 'u_admin';
      const resolvedOwnerName = currentState.ownerName || currentUser?.username || '主揪';

      // 若推播者是受邀共編者（會員或訪客），自動在 collaborators 陣列中更新自己的最後共編時間
      const updatedCollaborators = isCollaboratorOrGuest
        ? upsertCollaboratorEntry(
            currentState.collaborators,
            {
              userId: currentUser?.userId || 'guest',
              name: currentUser?.username || '旅伴',
              role: currentUser?.role === 'guest' ? 'guest' : 'member',
            },
            resolvedOwnerId,
            resolvedOwnerName
          )
        : currentState.collaborators || [];

      const nowIso = new Date().toISOString();
      const sanitizedState = {
        ...currentState,
        firebaseDbUrl: '', // 絕不在共編封包中暴露任何人的 Firebase 網址
        coverUrl: safeCoverUrl,
        isCoEditing: true,
        ownerId: resolvedOwnerId,
        ownerName: resolvedOwnerName,
        collaborators: updatedCollaborators,
        buildTime: nowIso,
      };

      const editorName = currentUser?.username || '旅伴';

      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: sanitizedState,
          updatedAt: nowIso,
          updatedBy: editorName,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // 若此共編專案同時發佈過免登入唯讀手冊，同步更新 /public_guides/<shareId>.json
      const pubShareId = (
        sanitizedState.publicShareId ||
        currentProjectMeta?.publicShareId ||
        ''
      ).trim();
      if (pubShareId) {
        publishPublicReadOnlyGuide(pubShareId, sanitizedState).catch(() => {});
      }

      // 若推播期間本地沒有再產生更新的修改，同步將本地 buildTime 與基準時間戳對齊為此最後儲存時間
      lastPushedBuildTimeRef.current = nowIso;
      lastPushedCoverRef.current = safeCoverUrl || '';
      if (useGuideStore.getState().buildTime === snapshotBuildTimeBeforePush) {
        useGuideStore.setState({ buildTime: nowIso });
      }

      setStatus('synced');
      const timeStr = new Date(nowIso).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastSyncedAt(timeStr);
      setLastEditor(editorName);
      setMessage(`已同步共編進度（由 ${editorName} 儲存）`);
      return true;
    } catch (err) {
      console.warn('離線模式運行中，無法寫入共編房間:', err);
      setStatus('offline');
      setMessage('離線編輯中（待網路恢復後可同步）');
      return false;
    } finally {
      isPushingRef.current = false;
    }
  }, [getEndpoint, getSnapshot, currentUser, isCollaboratorOrGuest]);

  const syncWithCloud = useCallback(
    async (silent = false) => {
      const endpoint = getEndpoint();
      if (!endpoint) {
        setStatus('idle');
        setMessage('尚未指定共編房間 ID');
        return;
      }

      // 正在推播中，不進行拉取以免覆蓋剛送出的內容
      if (isPushingRef.current) return;

      // 背景自動同步（window.focus / 15秒輪詢）時，若本地有尚未完成推播的變更（例如剛上傳完封面照關閉選檔視窗），先跳過拉取，讓本地推播優先完成
      const liveBuildTime = useGuideStore.getState().buildTime || '';
      const hasPendingLocalChanges = Boolean(
        liveBuildTime &&
          lastPushedBuildTimeRef.current &&
          liveBuildTime !== lastPushedBuildTimeRef.current
      );
      if (silent && hasPendingLocalChanges) {
        return;
      }

      if (!silent) setStatus('syncing');
      try {
        const res = await fetch(`${endpoint}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        // 若受邀共編者（或訪客）發現雲端房間已被專案主人刪除（deletedByOwner === true 或被永久刪除為 null）
        if (isCollaboratorOrGuest && (!data || data.deletedByOwner === true || !data.state)) {
          isApplyingCloudRef.current = true;
          const roomOrPid = currentProjectId || firebaseRoomId;
          if (currentUser?.role === 'guest') {
            alert('⚠️ 專案主人已刪除此共編專案，即將結束訪客共編模式。');
            logout();
          } else {
            alert('⚠️ 專案主人已刪除此共編專案，系統已自動從您的大廳移除此專案。');
            removeSharedProjectDeletedByOwner(roomOrPid || '');
          }
          return;
        }

        // 若受邀共編者（或訪客）被專案主人從「共編人清單」中移除
        if (
          isCollaboratorOrGuest &&
          Array.isArray(data?.state?.kickedCollaboratorIds) &&
          (data.state.kickedCollaboratorIds.includes(currentUser?.userId) ||
            data.state.kickedCollaboratorIds.includes(currentUser?.username))
        ) {
          isApplyingCloudRef.current = true;
          const roomOrPid = currentProjectId || firebaseRoomId;
          if (currentUser?.role === 'guest') {
            alert('⚠️ 您已被專案主人移出此共編房間。');
            logout();
          } else {
            alert('⚠️ 您已被專案主人移出此共編房間，系統已從您的大廳移除此專案。');
            removeSharedProjectDeletedByOwner(roomOrPid || '');
          }
          return;
        }

        // 若 fetch 過程中本地又發生了新的修改或推播，直接中止此次過時拉取
        const latestLocalBuild = useGuideStore.getState().buildTime || '';
        if (isPushingRef.current || (silent && latestLocalBuild !== liveBuildTime)) {
          return;
        }

        // Last-Save-Wins：嚴格比較「雲端最後儲存時間」vs「本地最後儲存時間（取兩者最大值）」
        const cloudUpdatedIso = data?.updatedAt || data?.state?.buildTime || '';
        const cloudTimestamp = parseTimestampMs(cloudUpdatedIso);
        const localTimestamp = Math.max(
          parseTimestampMs(lastPushedBuildTimeRef.current),
          parseTimestampMs(latestLocalBuild)
        );

        if (data?.state && cloudTimestamp > localTimestamp + 500) {
          isApplyingCloudRef.current = true;
          const resolvedCloudTime = cloudUpdatedIso || new Date().toISOString();
          lastPushedBuildTimeRef.current = resolvedCloudTime;
          const localCover = (getSnapshot().coverUrl || '').trim();
          const incomingState = {
            ...data.state,
            coverUrl:
              !data.state.coverUrl?.trim() && localCover ? localCover : data.state.coverUrl,
            buildTime: resolvedCloudTime,
          };
          importFromJSON(incomingState);
          useGuideStore.setState({ buildTime: resolvedCloudTime });
          lastPushedCoverRef.current = incomingState.coverUrl || '';
          setTimeout(() => {
            isApplyingCloudRef.current = false;
          }, 400);

          setStatus('synced');
          const timeStr = new Date(resolvedCloudTime).toLocaleTimeString('zh-TW', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          setLastSyncedAt(timeStr);
          const editor = data.updatedBy || '旅伴';
          setLastEditor(editor);
          setMessage(`已同步「${editor}」的最後儲存版本`);
        } else if (
          !silent &&
          (!data?.state || (!isCollaboratorOrGuest && localTimestamp > cloudTimestamp + 500))
        ) {
          // 雲端尚無資料，或專案主人本地最後儲存時間較新（例：在大廳換了封面或離線編輯過）→ 以本地最新儲存為準推上雲端
          await pushToCloud();
        } else if (!silent) {
          setStatus('synced');
          if (data?.updatedBy) setLastEditor(data.updatedBy);
          if (cloudUpdatedIso) {
            setLastSyncedAt(
              new Date(cloudUpdatedIso).toLocaleTimeString('zh-TW', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
          }
          setMessage(
            data?.updatedBy
              ? `目前已是最新版本（最後由「${data.updatedBy}」儲存）`
              : '目前已是最新共編版本'
          );
        }
      } catch (err) {
        if (!silent) {
          console.warn('離線模式運行中，無法存取共編房間:', err);
          setStatus('offline');
          setMessage('離線模式運行中');
        }
      }
    },
    [
      getEndpoint,
      importFromJSON,
      getSnapshot,
      pushToCloud,
      isCollaboratorOrGuest,
      currentProjectId,
      firebaseRoomId,
      currentUser,
      logout,
      removeSharedProjectDeletedByOwner,
    ]
  );

  // 初次進入產生器或切換房間時，僅在「已開啟共同編輯」的專案依最後儲存時間同步
  useEffect(() => {
    if (activeView === 'generator' && currentProjectId && isCoEditActive) {
      syncWithCloud(false);
    }
  }, [activeView, currentProjectId, firebaseRoomId, isCoEditActive]);

  // 當本地編輯內容變更且已開啟共同編輯時，自動推播至 /shared_rooms/（封面變更 200ms 立即推播，一般文字 1.5 秒防抖）
  useEffect(() => {
    if (activeView !== 'generator' || !currentProjectId || !buildTime || !isCoEditActive) return;
    if (isApplyingCloudRef.current) return;
    if (buildTime === lastPushedBuildTimeRef.current) return;

    const isCoverChanged = (coverUrl || '') !== lastPushedCoverRef.current;
    const delayMs = isCoverChanged ? 200 : 1500;

    const timer = window.setTimeout(() => {
      pushToCloud();
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [buildTime, coverUrl, activeView, currentProjectId, isCoEditActive, pushToCloud]);

  // 視窗重新獲得焦點或每 15 秒背景輪詢檢查旅伴是否有新修改（僅限已開啟共編的專案）
  useEffect(() => {
    if (activeView !== 'generator' || !currentProjectId || !isCoEditActive) return;
    const onFocus = () => syncWithCloud(true);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(() => {
      if (!isApplyingCloudRef.current) {
        syncWithCloud(true);
      }
    }, 15000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [activeView, currentProjectId, isCoEditActive, syncWithCloud]);

  return {
    status,
    lastSyncedAt,
    lastEditor,
    message,
    syncWithCloud: () => syncWithCloud(false),
    pushToCloud,
  };
};

