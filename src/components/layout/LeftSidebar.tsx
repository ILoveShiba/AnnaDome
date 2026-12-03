import React, { useMemo, useState, useEffect } from 'react';
import { useGuideStore, HubNavTab } from '../../store/useGuideStore';
import { useAuthStore } from '../../store/useAuthStore';
import { fetchAllRegisteredMembers } from '../../services/memberRegistry';

export interface LeftSidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const projects = useGuideStore((s) => s.projects);
  const trashedProjects = useGuideStore((s) => s.trashedProjects);
  const activeView = useGuideStore((s) => s.activeView);
  const hubTab = useGuideStore((s) => s.hubTab);
  const setHubTab = useGuideStore((s) => s.setHubTab);
  const createNewBlankTripAndEnter = useGuideStore((s) => s.createNewBlankTripAndEnter);

  const currentUser = useAuthStore((s) => s.currentUser);
  const setSettingsModalOpen = useAuthStore((s) => s.setSettingsModalOpen);
  const logout = useAuthStore((s) => s.logout);
  const isAdmin = currentUser?.role === 'admin';
  const [memberCount, setMemberCount] = useState<number>(0);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAllRegisteredMembers().then((res) => {
      if (res.ok) setMemberCount(res.members.length);
    });
  }, [isAdmin, hubTab]);

  const today = useMemo(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  const counts = useMemo(() => {
    const active = projects.filter(
      (p) => !p.isSharedWithMe && (!p.endDate || p.endDate >= today)
    ).length;
    const shared = projects.filter((p) => Boolean(p.isSharedWithMe)).length;
    const completed = projects.filter(
      (p) => !p.isSharedWithMe && Boolean(p.endDate && p.endDate < today)
    ).length;
    return {
      all: projects.length,
      active,
      shared,
      completed,
      trash: trashedProjects.length,
    };
  }, [projects, trashedProjects, today]);

  // 若目前在「共編專案」頁籤但共編專案變為 0，自動切回大廳
  useEffect(() => {
    if (hubTab === 'shared' && counts.shared === 0) {
      setHubTab('all');
    }
  }, [hubTab, counts.shared, setHubTab]);

  if (!currentUser || currentUser.role === 'guest') return null;

  const navItems: Array<{
    tab: HubNavTab;
    icon: string;
    label: string;
    count: number;
    badgeClass: string;
    visible: boolean;
  }> = [
    {
      tab: 'all',
      icon: '🏠',
      label: '專案大廳',
      count: counts.all,
      badgeClass: 'bg-slate-700 text-slate-200',
      visible: true,
    },
    {
      tab: 'active',
      icon: '🧳',
      label: '籌備專案',
      count: counts.active,
      badgeClass: 'bg-blue-600/30 text-blue-200',
      visible: true,
    },
    {
      tab: 'shared',
      icon: '🤝',
      label: '共編專案',
      count: counts.shared,
      badgeClass: 'bg-indigo-500/35 text-indigo-200',
      visible: counts.shared > 0,
    },
    {
      tab: 'completed',
      icon: '📜',
      label: '典藏專案',
      count: counts.completed,
      badgeClass: 'bg-amber-500/25 text-amber-200',
      visible: true,
    },
    {
      tab: 'trash',
      icon: '🗑️',
      label: '刪除暫存區',
      count: counts.trash,
      badgeClass: 'bg-rose-500/30 text-rose-200',
      visible: true,
    },
    {
      tab: 'members',
      icon: '🛡️',
      label: '會員管理',
      count: memberCount,
      badgeClass: 'bg-emerald-500/30 text-emerald-200',
      visible: isAdmin,
    },
  ];

  const handleNavClick = (tab: HubNavTab) => {
    setHubTab(tab);
    onCloseMobile();
  };

  const renderSidebarBody = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 border-r border-slate-800 select-none">
      {/* 品牌頂部列與收合按鈕 */}
      <div
        className={`flex items-center border-b border-slate-800/90 h-[48px] shrink-0 ${
          isCollapsed ? 'justify-center px-1' : 'justify-between px-3.5'
        }`}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base">✈️</span>
            <span className="font-bold text-sm text-[#f4d068] truncate">
              旅遊手冊中心
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          title={isCollapsed ? '展開左側選單' : '收合左側選單'}
          className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold cursor-pointer transition-colors"
        >
          {isCollapsed ? '»' : '«'}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs font-bold cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* 主選單列表 */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
        {!isCollapsed && (
          <div className="px-2 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
            專案導覽
          </div>
        )}

        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const isSelected = activeView === 'hub' && hubTab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                title={isCollapsed ? `${item.label} (${item.count})` : undefined}
                onClick={() => handleNavClick(item.tab)}
                className={`w-full flex items-center rounded-xl transition-all cursor-pointer ${
                  isCollapsed
                    ? 'justify-center py-2.5 px-1 relative'
                    : 'justify-between px-3 py-2.5 gap-2'
                } ${
                  isSelected
                    ? 'bg-[#c86d51] text-white font-bold shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/90 hover:text-white font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[15px] leading-none shrink-0">{item.icon}</span>
                  {!isCollapsed && (
                    <span className="text-[13px] truncate">{item.label}</span>
                  )}
                </span>

                {!isCollapsed ? (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : item.badgeClass
                    }`}
                  >
                    {item.count}
                  </span>
                ) : (
                  item.count > 0 && (
                    <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-slate-700 text-[9.5px] font-bold text-slate-100 flex items-center justify-center">
                      {item.count}
                    </span>
                  )
                )}
              </button>
            );
          })}

        <div className="pt-3 mt-3 border-t border-slate-800/80">
          <button
            type="button"
            title={isCollapsed ? '開啟新旅程' : undefined}
            onClick={() => {
              createNewBlankTripAndEnter();
              onCloseMobile();
            }}
            className={`w-full flex items-center rounded-xl bg-blue-600/90 hover:bg-blue-500 text-white font-bold transition-colors cursor-pointer shadow-xs ${
              isCollapsed ? 'justify-center py-2.5 px-1' : 'justify-center gap-1.5 px-3 py-2 text-xs'
            }`}
          >
            <span>➕</span>
            {!isCollapsed && <span>開啟新旅程</span>}
          </button>
        </div>
      </div>

      {/* 底部帳號與設定捷徑 */}
      <div className="border-t border-slate-800/90 p-2 space-y-1 shrink-0">
        <button
          type="button"
          title={isCollapsed ? '設定' : undefined}
          onClick={() => {
            setSettingsModalOpen(true);
            onCloseMobile();
          }}
          className={`w-full flex items-center rounded-lg text-amber-300 hover:bg-slate-800 transition-colors cursor-pointer ${
            isCollapsed ? 'justify-center py-2' : 'gap-2 px-3 py-2 text-xs font-semibold'
          }`}
        >
          <span>⚙️</span>
          {!isCollapsed && <span className="truncate">儲存與雲端設定</span>}
        </button>

        <button
          type="button"
          title={isCollapsed ? `登出 (${currentUser.username})` : undefined}
          onClick={() => logout()}
          className={`w-full flex items-center rounded-lg text-rose-300 hover:bg-rose-950/70 transition-colors cursor-pointer ${
            isCollapsed ? 'justify-center py-2' : 'gap-2 px-3 py-2 text-xs font-semibold'
          }`}
        >
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.username}
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded-full border border-slate-500 shrink-0"
            />
          ) : (
            <span>🚪</span>
          )}
          {!isCollapsed && (
            <span className="truncate">登出 ({currentUser.username})</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* 桌機版固定左側欄 (md+) */}
      <aside
        id="left-sidebar"
        className={`hidden md:block shrink-0 sticky top-0 h-screen z-40 transition-all duration-200 no-print ${
          collapsed ? 'w-[60px]' : 'w-[216px]'
        }`}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      {/* 手機版抽屜遮罩與側邊欄 (< md) */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex no-print"
          onClick={onCloseMobile}
        >
          <div
            className="w-[240px] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarBody(false)}
          </div>
        </div>
      )}
    </>
  );
};
