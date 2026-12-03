import React, { useRef, useState, useEffect } from 'react';
import {
  useGuideStore,
  generateShortTripCode,
  isLegacyLongTripId,
} from '../../store/useGuideStore';
import { useAuthStore } from '../../store/useAuthStore';
import { signInWithGoogle, isFileProtocolEnv } from '../../services/firebaseAuth';

export interface HeaderBarProps {
  lastSavedAt: string;
  onEnableCoEditing?: () => void;
  onOpenMobileMenu?: () => void;
}

/**
 * 雙層精簡常駐頂部導覽與標題列 (#sticky-top-header)：
 * - 固定於畫面最上方 (sticky top-0 z-40)
 * - 將「自動儲存狀態」整合至第一層，並將「資料備份 / 資料匯入 / 清空內容」收納進「⋯ 更多工具」選單，大幅釋放垂直畫面空間
 */
export const HeaderBar: React.FC<HeaderBarProps> = ({
  lastSavedAt,
  onEnableCoEditing,
  onOpenMobileMenu,
}) => {
  const guideTitle = useGuideStore((s) => s.guideTitle);
  const currentProjectId = useGuideStore((s) => s.currentProjectId);
  const firebaseRoomId = useGuideStore((s) => s.firebaseRoomId);
  const isCoEditing = useGuideStore((s) => s.isCoEditing);
  const projects = useGuideStore((s) => s.projects);
  const updateField = useGuideStore((s) => s.updateField);
  const returnToHub = useGuideStore((s) => s.returnToHub);
  const createNewBlankTripAndEnter = useGuideStore((s) => s.createNewBlankTripAndEnter);
  const saveCurrentProjectToHub = useGuideStore((s) => s.saveCurrentProjectToHub);
  const getSnapshot = useGuideStore((s) => s.getSnapshot);
  const importFromJSON = useGuideStore((s) => s.importFromJSON);
  const resetToDefault = useGuideStore((s) => s.resetToDefault);
  const setPreviewModalOpen = useGuideStore((s) => s.setPreviewModalOpen);
  const reloadProjectsForUser = useGuideStore((s) => s.reloadProjectsForUser);
  const joinSharedRoomProject = useGuideStore((s) => s.joinSharedRoomProject);

  const currentUser = useAuthStore((s) => s.currentUser);
  const register = useAuthStore((s) => s.register);
  const loginWithGoogleProfile = useAuthStore((s) => s.loginWithGoogleProfile);
  const setSettingsModalOpen = useAuthStore((s) => s.setSettingsModalOpen);
  const logout = useAuthStore((s) => s.logout);
  const isGuest = currentUser?.role === 'guest';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [justSavedToast, setJustSavedToast] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [guestRegOpen, setGuestRegOpen] = useState(false);
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');
  const [isGoogleUpgrading, setIsGoogleUpgrading] = useState(false);

  const handleGuestGoogleUpgrade = async () => {
    setRegError('');
    setIsGoogleUpgrading(true);
    const targetRoom = (firebaseRoomId || currentUser?.guestRoomId || currentProjectId || '').trim();
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        if (!res.cancelled) setRegError(res.message);
        return;
      }
      if (res.redirecting || !res.profile) return;
      const authRes = await loginWithGoogleProfile(res.profile);
      if (!authRes.ok) {
        setRegError(authRes.message);
        return;
      }
      if (authRes.user) {
        reloadProjectsForUser(authRes.user.userId);
        if (targetRoom) {
          await joinSharedRoomProject(targetRoom, false);
        }
      }
      setGuestRegOpen(false);
      alert('🎉 已綁定 Google 帳號升級成功！此共編專案已自動加入您的個人大廳。');
    } finally {
      setIsGoogleUpgrading(false);
    }
  };

  const handleGuestUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    const targetRoom = (firebaseRoomId || currentUser?.guestRoomId || currentProjectId || '').trim();
    const res = register(regUsername, regPassword);
    if (!res.ok) {
      setRegError(res.message);
      return;
    }
    const newUser = useAuthStore.getState().currentUser;
    if (newUser) {
      reloadProjectsForUser(newUser.userId);
      if (targetRoom) {
        await joinSharedRoomProject(targetRoom, false);
      }
    }
    setGuestRegOpen(false);
    setRegUsername('');
    setRegPassword('');
    alert('🎉 註冊新帳號成功！此共編專案已自動加入您的個人大廳。');
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSaveToHub = () => {
    saveCurrentProjectToHub();
    setJustSavedToast(true);
    setTimeout(() => setJustSavedToast(false), 1800);
  };

  const handleExportJson = () => {
    setMoreMenuOpen(false);
    const data = getSnapshot();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSuffix = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${(data.guideTitle || 'travel_guide').replace(/[\\/:*?"<>|]/g, '_')}_${dateSuffix}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMoreMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importFromJSON(parsed);
        alert('🎉 行程資料匯入成功！');
      } catch {
        alert('JSON 格式錯誤，請確認檔案！');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClearProject = () => {
    setMoreMenuOpen(false);
    if (window.confirm('確定要清空本專案已填寫的所有明細內容嗎？')) {
      resetToDefault();
    }
  };

  const isSharedWithMe = Boolean(
    projects.find((p) => p.id === currentProjectId)?.isSharedWithMe
  );
  const coEditActive = Boolean(isCoEditing || isSharedWithMe);

  return (
    <header
      id="sticky-top-header"
      className="sticky top-0 z-40 bg-[#f4f6f8]/95 backdrop-blur-md border-b border-slate-300 shadow-sm no-print"
    >
      {/* 第一層：頂部迷你導覽列 (#mini-nav, #0f172a) */}
      <nav
        id="mini-nav"
        className="bg-[#0f172a] text-white px-4 py-1.5 border-b border-slate-800"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 min-h-[26px]">
          <div className="flex items-center gap-2 min-w-0">
            {!isGuest && onOpenMobileMenu && (
              <button
                type="button"
                onClick={onOpenMobileMenu}
                title="開啟側邊選單"
                className="md:hidden bg-slate-800 hover:bg-slate-700 text-white px-2 py-1 rounded-lg text-xs font-bold cursor-pointer"
              >
                ☰
              </button>
            )}
            {!isGuest ? (
              <button
                type="button"
                onClick={returnToHub}
                className="bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/40 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                ⬅ 返回大廳
              </button>
            ) : (
              <span className="bg-emerald-700/80 border border-emerald-400/40 text-emerald-100 px-2.5 py-0.5 rounded-lg text-xs font-bold whitespace-nowrap">
                👋 訪客共編
              </span>
            )}

            <span
              id="navCurrentTripName"
              className="text-[13px] font-semibold text-[#f4d068] truncate inline-flex items-center gap-1.5"
            >
              {!isGuest && currentUser?.avatarUrl && (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.username}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-full border border-slate-500 shrink-0"
                />
              )}
              <span className="truncate">
                [{isGuest ? `訪客：${currentUser?.username}` : currentUser?.username}] {guideTitle.trim() || '未命名新旅程'}
              </span>
            </span>

            <span
              id="saveStatus"
              className="hidden sm:inline-flex items-center text-[11px] text-slate-400 whitespace-nowrap"
            >
              {lastSavedAt ? `· 💾 已儲存 (${lastSavedAt})` : '· 💾 自動暫存中'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {!isGuest ? (
              <>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>⚙️ 設定</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveToHub}
                  className="bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {justSavedToast ? '✅ 已同步' : '💾 儲存'}
                </button>

                <button
                  type="button"
                  onClick={createNewBlankTripAndEnter}
                  className="bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-600 px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  ＋ 新旅程
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRegUsername(currentUser?.username || '');
                    setRegPassword('');
                    setRegError('');
                    setGuestRegOpen(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/50 px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  ✨ 註冊新帳號
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="bg-rose-900 hover:bg-rose-800 text-rose-100 border border-rose-700 px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  🚪 離開共編
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* 第二層：精簡標題橫幅與主功能列 */}
      <div className="max-w-7xl mx-auto px-3 py-1.5">
        <div className="bg-gradient-to-r from-[#0d1b2a] via-[#1b263b] to-[#0d1b2a] text-white px-3.5 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <h1 className="m-0 text-sm sm:text-[16.5px] font-bold text-[#f4d068] flex items-center gap-1.5">
            <span>旅行手冊一鍵產生器</span>
          </h1>

          {/* 主按鈕：開啟共同編輯 ＋ 即時預覽 ＋ 更多工具下拉選單 */}
          <div className="flex flex-wrap items-center gap-1.5">
            {!isGuest && (
              <button
                type="button"
                onClick={() => {
                  if (isSharedWithMe) return;
                  const nextVal = !isCoEditing;
                  if (nextVal && isLegacyLongTripId(firebaseRoomId)) {
                    const existingIds = projects.flatMap((p) => [p.id, p.roomId || '']);
                    const shortCode = generateShortTripCode(existingIds);
                    updateField('firebaseRoomId', shortCode);
                  }
                  updateField('isCoEditing', nextVal);
                  if (nextVal && onEnableCoEditing) {
                    onEnableCoEditing();
                  }
                }}
                className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer inline-flex items-center gap-1 border transition-colors shadow-xs ${
                  coEditActive
                    ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-400 text-white'
                    : 'bg-blue-600 hover:bg-blue-500 border-blue-400/60 text-white'
                }`}
              >
                {coEditActive ? '👥 共同編輯開啟中' : '🤝 開啟共同編輯'}
              </button>
            )}

            <button
              type="button"
              id="btnPreview"
              onClick={() => {
                saveCurrentProjectToHub();
                setPreviewModalOpen(true);
              }}
              className="bg-[#c86d51] hover:bg-[#b55e43] border border-amber-400/50 text-white px-3 py-1 rounded-md text-xs font-bold cursor-pointer inline-flex items-center gap-1 shadow-xs"
            >
              👁️ 即時預覽
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportJson}
            />

            {/* ⋯ 更多工具收納選單 */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                className="bg-slate-700 hover:bg-slate-600 border border-slate-500 text-white px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer inline-flex items-center gap-1"
              >
                <span>⋯ 更多工具</span>
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-slate-700 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <span>📥 資料備份 (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                  >
                    <span>📤 資料匯入 (JSON)</span>
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={handleClearProject}
                    className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-600 font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <span>🗑️ 清空本專案內容</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* 訪客於共編室內直接「✨ 註冊新帳號」升級彈窗 */}
      {guestRegOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setGuestRegOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ✨ 註冊新帳號（旅伴行程共編室）
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  註冊後將自動把此共編專案保存進您的個人大廳
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuestRegOpen(false)}
                className="text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* 一鍵使用 Google 帳號快速升級 */}
            {!isFileProtocolEnv() && (
              <div className="mb-3">
                <button
                  type="button"
                  disabled={isGoogleUpgrading}
                  onClick={handleGuestGoogleUpgrade}
                  className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-55 border border-slate-300 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
                    />
                  </svg>
                  <span>
                    {isGoogleUpgrading
                      ? '正在連線 Google...'
                      : '使用 Google 帳號快速升級並保留專案'}
                  </span>
                </button>
                <div className="relative flex items-center justify-center my-3">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="bg-white px-2 text-[10.5px] font-semibold text-slate-400">
                    或手動設定帳號密碼
                  </span>
                  <div className="border-t border-slate-200 w-full" />
                </div>
              </div>
            )}

            <form onSubmit={handleGuestUpgradeSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  帳號名稱 (至少 2 字元)
                </label>
                <input
                  type="text"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="請輸入想建立的帳號名稱"
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  設定密碼
                </label>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="請設定登入密碼"
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {regError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">
                  ⚠️ {regError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGuestRegOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  ✨ 確認註冊並保留專案
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
