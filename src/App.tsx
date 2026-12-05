import React, { useState, useMemo, useEffect, useRef } from 'react';
import { LoginView } from './components/auth/LoginView';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { ProjectHubView } from './components/hub/ProjectHubView';
import { UserSettingsModal } from './components/hub/UserSettingsModal';
import { HeaderBar } from './components/studio/HeaderBar';
import {
  SectionAnchorBar,
  STUDIO_ANCHOR_SECTIONS,
} from './components/studio/SectionAnchorBar';
import { CloudConfigSection } from './components/studio/CloudConfigSection';
import { BasicInfoSection } from './components/studio/BasicInfoSection';
import { CompanionSection } from './components/studio/CompanionSection';
import { FlightSection } from './components/studio/FlightSection';
import { HotelManager } from './components/studio/HotelManager';
import { DayCard } from './components/studio/ItineraryPlanner/DayCard';
import { ShoppingManager } from './components/studio/ShoppingManager';
import { CouponManager } from './components/studio/CouponManager';
import { DocManager } from './components/studio/DocManager';
import { NoteManager } from './components/studio/NoteManager';
import { PreviewModal } from './components/guide-view/PreviewModal';
import { PublicGuideView } from './components/guide-view/PublicGuideView';
import { usePreviewSync } from './services/previewSync';
import { useGuideStore } from './store/useGuideStore';
import { useAuthStore } from './store/useAuthStore';
import { useAutoSave } from './hooks/useAutoSave';
import { useCloudSync } from './hooks/useCloudSync';
import { checkMemberDisabledStatus } from './services/memberRegistry';

const MainWorkspaceApp: React.FC = () => {
  const [dragDayIdx, setDragDayIdx] = useState<number | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string>('studio-sec-0');
  // 第一層 9 大章節手風琴互斥展開狀態（預設僅 0. 基本區塊展開）
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    'studio-sec-0': true,
  });
  // 第二層 每日行程 Day 1 / Day 2... 手風琴互斥展開狀態（預設收合）
  const [openDayId, setOpenDayId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [fabSaveLabel, setFabSaveLabel] = useState<string>('');
  const [isSavingFab, setIsSavingFab] = useState<boolean>(false);
  const [sampleArchivedNoticeOpen, setSampleArchivedNoticeOpen] = useState<boolean>(false);
  const [invitedRoomId, setInvitedRoomId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('room');
    } catch {
      return null;
    }
  });

  const currentUser = useAuthStore((s) => s.currentUser);
  const logout = useAuthStore((s) => s.logout);
  const reloadProjectsForUser = useGuideStore((s) => s.reloadProjectsForUser);
  const joinSharedRoomProject = useGuideStore((s) => s.joinSharedRoomProject);

  const activeView = useGuideStore((s) => s.activeView);
  const currentProjectId = useGuideStore((s) => s.currentProjectId);
  const isCoEditing = useGuideStore((s) => s.isCoEditing);
  const projects = useGuideStore((s) => s.projects);
  const days = useGuideStore((s) => s.days);
  const addDay = useGuideStore((s) => s.addDay);
  const reorderDays = useGuideStore((s) => s.reorderDays);
  const buildTime = useGuideStore((s) => s.buildTime);
  const saveCurrentProjectToHub = useGuideStore((s) => s.saveCurrentProjectToHub);
  const setPreviewModalOpen = useGuideStore((s) => s.setPreviewModalOpen);

  const prevDayIdsRef = useRef<Set<string>>(new Set(days.map((d) => d.id)));
  const pendingExpandNewDayRef = useRef<boolean>(false);

  const initialBuildTime = useMemo(() => buildTime || new Date().toISOString(), []);
  const { lastSavedAt } = useAutoSave();
  const { status, message, lastSyncedAt, syncWithCloud, pushToCloud } =
    useCloudSync(initialBuildTime);

  // 追蹤目前編輯中的章節以凸顯外框與錨點列高亮
  usePreviewSync(activeView, setActiveSectionId);

  // 啟動與視窗聚焦時檢查一般會員是否已被管理者停用，若停用則立即強制登出並提示
  useEffect(() => {
    if (!currentUser || currentUser.role === 'admin' || currentUser.role === 'guest') {
      return;
    }
    const verifyAccess = () => {
      checkMemberDisabledStatus(currentUser.userId).then((res) => {
        if (res.disabled) {
          logout('您的帳號已被管理者停用，系統已自動登出；如有疑問請聯繫管理者。');
        }
      });
    };
    verifyAccess();
    window.addEventListener('focus', verifyAccess);
    const timer = window.setInterval(verifyAccess, 60000);
    return () => {
      window.removeEventListener('focus', verifyAccess);
      window.clearInterval(timer);
    };
  }, [currentUser?.userId, currentUser?.role, logout]);

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'guest' && currentUser.guestRoomId) {
      joinSharedRoomProject(currentUser.guestRoomId, true);
      return;
    }
    reloadProjectsForUser(currentUser.userId);
    if (invitedRoomId && invitedRoomId.trim()) {
      const targetRoom = invitedRoomId.trim();
      joinSharedRoomProject(targetRoom, false).then(() => {
        setInvitedRoomId(null);
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('room');
          window.history.replaceState({}, '', url.toString());
        } catch {}
      });
    }
  }, [currentUser?.userId]);

  useEffect(() => {
    if (activeView === 'generator') {
      setActiveSectionId('studio-sec-0');
      setOpenSections({ 'studio-sec-0': true });
      setOpenDayId(null);
      window.scrollTo({ top: 0 });
    }
  }, [activeView, currentProjectId]);

  // 新增天數時自動展開該新建立的一天並收合其他天
  useEffect(() => {
    if (pendingExpandNewDayRef.current) {
      const newlyAdded = days.find((d) => !prevDayIdsRef.current.has(d.id));
      if (newlyAdded) {
        setOpenDayId(newlyAdded.id);
      }
      pendingExpandNewDayRef.current = false;
    }
    prevDayIdsRef.current = new Set(days.map((d) => d.id));
  }, [days]);

  // 第一層章節手風琴互斥切換：打開某章節時自動收合其他章節
  const handleToggleSectionExclusive = (secId: string) => {
    setActiveSectionId(secId);
    setOpenSections((prev) => (prev[secId] ? { ...prev, [secId]: false } : { [secId]: true }));
  };

  // 從頂部錨點列點擊某章節：自動互斥展開目標章節並收合其他章節
  const handleJumpSectionExclusive = (secId: string) => {
    setActiveSectionId(secId);
    setOpenSections({ [secId]: true });
  };

  // 一鍵全部展開或全部收合所有章節
  const handleToggleAllSections = () => {
    const anyClosed = STUDIO_ANCHOR_SECTIONS.some((s) => !openSections[s.id]);
    if (anyClosed) {
      const allOpen: Record<string, boolean> = {};
      STUDIO_ANCHOR_SECTIONS.forEach((s) => {
        allOpen[s.id] = true;
      });
      setOpenSections(allOpen);
    } else {
      setOpenSections({});
    }
  };

  // 未登入時顯示會員／訪客共編登入／註冊畫面
  if (!currentUser) {
    return (
      <LoginView
        invitedRoomId={invitedRoomId}
        onAuthSuccess={(userId, isGuest) => {
          if (isGuest && invitedRoomId) {
            joinSharedRoomProject(invitedRoomId, true);
          } else {
            reloadProjectsForUser(userId);
            if (invitedRoomId) {
              joinSharedRoomProject(invitedRoomId, false);
              setInvitedRoomId(null);
            }
          }
        }}
      />
    );
  }

  return (
    <div id="app-shell" className="min-h-screen bg-[#f4f6f8] text-slate-800 flex">
      {/* 全域會員儲存設定中心彈窗 */}
      <UserSettingsModal />

      {/* 手冊即時預覽唯讀開窗（點擊「👁️ 即時預覽」按鈕跳出，預設全部收合，支援手風琴互斥展開） */}
      <PreviewModal />

      {/* 左側導覽選單（大廳 / 籌備專案 / 共編專案 / 典藏專案 / 刪除暫存區，訪客模式不顯示） */}
      <LeftSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* 右側主內容容器 */}
      <div className="flex-1 min-w-0">
        {/* ==================== 狀態一：專案大廳模式 (#hub-view) ==================== */}
        <div
          style={{ display: activeView === 'hub' ? 'block' : 'none' }}
          className="no-print"
        >
          <ProjectHubView onOpenMobileMenu={() => setMobileSidebarOpen(true)} />
        </div>

        {/* ==================== 狀態二：手冊編輯／建立模式 (#generator-view) ==================== */}
        <div
          id="generator-view"
          style={{ display: activeView === 'generator' ? 'block' : 'none' }}
          className="pb-20"
        >
          <HeaderBar
            lastSavedAt={
              currentUser?.role === 'guest'
                ? lastSyncedAt || lastSavedAt
                : lastSavedAt || lastSyncedAt
            }
            onEnableCoEditing={pushToCloud}
            onOpenMobileMenu={() => setMobileSidebarOpen(true)}
            anchorBar={
              <SectionAnchorBar
                activeSectionId={activeSectionId}
                onSelectSection={handleJumpSectionExclusive}
                onToggleAllSections={handleToggleAllSections}
              />
            }
          />

          <main id="app-main" className="mx-auto px-3 sm:px-5 pt-2.5 max-w-4xl">
            {/* 單欄專注編輯表單區 (#studio-panel) */}
            <div id="studio-panel" className="no-print">
              <form
                id="guideForm"
                key={currentProjectId || 'none'}
                onSubmit={(e) => e.preventDefault()}
              >
                <CloudConfigSection
                  syncStatus={status}
                  syncMessage={message}
                  lastSyncedAt={lastSyncedAt}
                  onSyncNow={syncWithCloud}
                  onPushNow={pushToCloud}
                  isActive={activeSectionId === 'studio-sec-coedit'}
                  isOpen={Boolean(openSections['studio-sec-coedit'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-coedit')}
                  onRequestOpen={() => handleJumpSectionExclusive('studio-sec-coedit')}
                />

                <BasicInfoSection
                  isActive={activeSectionId === 'studio-sec-0'}
                  isOpen={Boolean(openSections['studio-sec-0'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-0')}
                />
                <CompanionSection
                  isActive={activeSectionId === 'studio-sec-1'}
                  isOpen={Boolean(openSections['studio-sec-1'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-1')}
                />
                <FlightSection
                  isActive={activeSectionId === 'studio-sec-2'}
                  isOpen={Boolean(openSections['studio-sec-2'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-2')}
                />
                <HotelManager
                  isActive={activeSectionId === 'studio-sec-3'}
                  isOpen={Boolean(openSections['studio-sec-3'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-3')}
                />

                {/* 每日行程與景點規劃（預設收合，點選 Day 2 時其他天自動收合） */}
                <details
                  id="studio-sec-4"
                  open={Boolean(openSections['studio-sec-4'])}
                  data-sync-section
                  data-sync-id="sync-days"
                  className={`group rounded-lg overflow-hidden mb-2 transition-all duration-150 ${
                    activeSectionId === 'studio-sec-4'
                      ? 'bg-[#fffcf9] border-2 border-[#c86d51] ring-2 ring-[#c86d51]/25 shadow-md'
                      : 'bg-white border border-[#dcd7d0] shadow-2xs'
                  }`}
                >
                  <summary
                    onClick={(e) => {
                      e.preventDefault();
                      handleToggleSectionExclusive('studio-sec-4');
                    }}
                    className={`list-none cursor-pointer select-none flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                      activeSectionId === 'studio-sec-4'
                        ? 'bg-[#334155] text-[#fde68a]'
                        : 'bg-[#475569] hover:bg-[#3b495c] text-[#f8fafc]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-[14px] leading-tight font-bold border-l-4 border-[#c86d51] pl-2 truncate">
                        每日行程與景點規劃
                      </div>
                      {activeSectionId === 'studio-sec-4' && (
                        <span title="目前編輯中" className="text-xs leading-none shrink-0">
                          ✏️
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-300 font-semibold group-open:rotate-180 transition-transform shrink-0">
                      ▼
                    </span>
                  </summary>

                  <div className="p-2.5">
                    <div id="daysContainer">
                      {days.map((day, idx) => (
                        <DayCard
                          key={day.id}
                          day={day}
                          dayIndex={idx}
                          totalDays={days.length}
                          isDayOpen={openDayId === day.id}
                          onToggleDayOpen={() =>
                            setOpenDayId((prev) => (prev === day.id ? null : day.id))
                          }
                          onDragStartDay={(fromIdx) => setDragDayIdx(fromIdx)}
                          onDragOverDay={(toIdx) => {
                            if (dragDayIdx !== null && dragDayIdx !== toIdx) {
                              reorderDays(dragDayIdx, toIdx);
                              setDragDayIdx(toIdx);
                            }
                          }}
                          onDragEndDay={() => setDragDayIdx(null)}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      id="btnAddDay"
                      onClick={() => {
                        pendingExpandNewDayRef.current = true;
                        addDay();
                      }}
                      className="bg-[#c86d51] hover:bg-[#b55e43] text-white px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer"
                    >
                      + 新增天數
                    </button>
                  </div>
                </details>

                <ShoppingManager
                  isActive={activeSectionId === 'studio-sec-5'}
                  isOpen={Boolean(openSections['studio-sec-5'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-5')}
                />
                <CouponManager
                  isActive={activeSectionId === 'studio-sec-6'}
                  isOpen={Boolean(openSections['studio-sec-6'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-6')}
                />
                <DocManager
                  isActive={activeSectionId === 'studio-sec-7'}
                  isOpen={Boolean(openSections['studio-sec-7'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-7')}
                />
                <NoteManager
                  isActive={activeSectionId === 'studio-sec-8'}
                  isOpen={Boolean(openSections['studio-sec-8'])}
                  onToggleOpen={() => handleToggleSectionExclusive('studio-sec-8')}
                />
              </form>
            </div>
          </main>

          {/* 右下角懸浮操作列：「💾 儲存」（會員與共編訪客皆可使用）＋「👁️ 即時預覽」 */}
          <div className="fixed bottom-5 right-5 z-40 no-print flex items-center gap-2">
            <button
              type="button"
              disabled={isSavingFab}
              onClick={async () => {
                if (isSavingFab) return;
                setIsSavingFab(true);
                try {
                  const currentMeta = projects.find((p) => p.id === currentProjectId);
                  const coEditOn = Boolean(
                    isCoEditing ||
                      currentMeta?.isCoEditing ||
                      currentMeta?.isSharedWithMe ||
                      currentUser?.role === 'guest'
                  );
                  if (currentUser?.role === 'guest') {
                    // 訪客僅推播至目前受邀的單一共編房間，不寫入任何人的大廳清單
                    const ok = await pushToCloud();
                    setFabSaveLabel(ok ? '✅ 已儲存同步' : '⚠️ 同步失敗');
                  } else {
                    const saveRes = saveCurrentProjectToHub({ archiveSamplesIfNeeded: true });
                    if (saveRes.archivedSampleCount > 0) {
                      setSampleArchivedNoticeOpen(true);
                    }
                    if (coEditOn) {
                      const ok = await pushToCloud();
                      setFabSaveLabel(ok ? '✅ 已儲存同步' : '✅ 已存本機');
                    } else {
                      setFabSaveLabel('✅ 已儲存');
                    }
                  }
                  window.setTimeout(() => setFabSaveLabel(''), 2000);
                } finally {
                  setIsSavingFab(false);
                }
              }}
              className="bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white px-4 py-2.5 rounded-full text-sm font-bold shadow-xl border border-emerald-400/50 inline-flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
            >
              <span>
                {isSavingFab ? '⏳ 儲存中...' : fabSaveLabel || '💾 儲存'}
              </span>
            </button>

            <button
              type="button"
              id="btnPreview"
              onClick={() => {
                if (currentUser?.role !== 'guest') {
                  saveCurrentProjectToHub();
                }
                setPreviewModalOpen(true);
              }}
              className="bg-[#c86d51] hover:bg-[#b55e43] text-white px-4 py-2.5 rounded-full text-sm font-bold shadow-xl border border-amber-300/60 inline-flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
            >
              <span>👁️ 即時預覽</span>
            </button>
          </div>

          {/* 第一次儲存自建旅程時：範例行程自動收置垃圾桶提醒視窗 */}
          {sampleArchivedNoticeOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
              onClick={() => setSampleArchivedNoticeOpen(false)}
            >
              <div
                className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2 text-base font-bold text-slate-900 mb-2">
                  <span>🗑️ 範例行程已自動收納</span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed mb-2 font-semibold">
                  範例行程將自動收置垃圾桶
                </p>
                <p className="text-xs text-slate-500 leading-relaxed mb-5">
                  原內建的範例旅程已移至「🗑️ 刪除暫存區」（保留 10 天），期間內若需參考隨時可以一鍵還原。
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSampleArchivedNoticeOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#475569] hover:bg-[#334155] text-white text-xs font-bold cursor-pointer shadow-xs"
                  >
                    我知道了
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const [publicViewId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const v = (params.get('view') || '').trim();
      return v || null;
    } catch {
      return null;
    }
  });

  // 透過「🔗 分享手冊 (?view=xxx)」開啟時，免登入直接進入全版唯讀手冊模式
  if (publicViewId) {
    return <PublicGuideView shareId={publicViewId} />;
  }

  return <MainWorkspaceApp />;
};

export default App;
