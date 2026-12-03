import React, { useEffect, useMemo, useState } from 'react';
import {
  RegisteredMemberRecord,
  fetchAllRegisteredMembers,
  setMemberDisabledByAdmin,
  clearMemberCloudDataAndDisable,
  removeMemberRecordAndData,
} from '../../services/memberRegistry';
import { getFirebaseProjectId } from '../../services/firebaseAuth';

export interface AdminMembersPanelProps {
  onCountChange?: (count: number) => void;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd} ${hh}:${min}`;
}

export const AdminMembersPanel: React.FC<AdminMembersPanelProps> = ({
  onCountChange,
}) => {
  const [members, setMembers] = useState<RegisteredMemberRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string>('');
  const [searchText, setSearchText] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadMembers = async () => {
    setLoading(true);
    setErrorMsg('');
    const res = await fetchAllRegisteredMembers();
    if (!res.ok) {
      setErrorMsg(res.message || '讀取會員清單失敗');
    } else {
      setMembers(res.members);
      onCountChange?.(res.members.length);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const stats = useMemo(() => {
    const total = members.length;
    const googleCount = members.filter((m) => m.provider === 'google').length;
    const activeCount = members.filter((m) => !m.disabled).length;
    const disabledCount = members.filter((m) => Boolean(m.disabled)).length;
    const totalCloudProjects = members.reduce(
      (sum, m) => sum + (typeof m.projectCount === 'number' ? m.projectCount : 0),
      0
    );
    return { total, googleCount, activeCount, disabledCount, totalCloudProjects };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter === 'active' && m.disabled) return false;
      if (statusFilter === 'disabled' && !m.disabled) return false;
      if (!q) return true;
      return (
        (m.username || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.userId || '').toLowerCase().includes(q)
      );
    });
  }, [members, searchText, statusFilter]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 4500);
  };

  const handleToggleDisable = (member: RegisteredMemberRecord) => {
    const willDisable = !member.disabled;
    setConfirmAction({
      title: willDisable ? '🚫 停用會員帳號確認' : '✅ 解除停用確認',
      message: willDisable
        ? `確定要停用「${member.username}」${member.email ? `（${member.email}）` : ''}嗎？\n\n停用後對方將立即無法登入並被自動登出系統（其雲端專案仍會保留，您隨時可解除停用）。`
        : `確定要解除「${member.username}」的停用狀態，讓其重新登入使用嗎？`,
      confirmLabel: willDisable ? '確定停用帳號' : '確定解除停用',
      danger: willDisable,
      onConfirm: async () => {
        setBusyId(member.userId);
        const res = await setMemberDisabledByAdmin(member.userId, willDisable);
        setBusyId('');
        if (res.ok) {
          showToast(res.message);
          await loadMembers();
        } else {
          setErrorMsg(res.message);
        }
      },
    });
  };

  const handleClearDataAndDisable = (member: RegisteredMemberRecord) => {
    setConfirmAction({
      title: '🗑️ 清除雲端資料並停用帳號',
      message: `確定要清除「${member.username}」${member.email ? `（${member.email}）` : ''}在雲端的所有旅遊專案，並同時停用此帳號嗎？\n\n此動作將永久刪除其雲端專案（無法復原），且對方將無法再登入系統。`,
      confirmLabel: '確定清除資料並停用',
      danger: true,
      onConfirm: async () => {
        setBusyId(member.userId);
        const res = await clearMemberCloudDataAndDisable(member.userId);
        setBusyId('');
        if (res.ok) {
          showToast(res.message);
          await loadMembers();
        } else {
          setErrorMsg(res.message);
        }
      },
    });
  };

  const handleRemoveRecord = (member: RegisteredMemberRecord) => {
    setConfirmAction({
      title: '✕ 從名冊徹底移除紀錄與雲端資料',
      message: `確定要從會員名冊中刪除「${member.username}」的紀錄與雲端專案資料嗎？\n\n⚠️ 注意：若該帳號未來再次以 Google 登入，系統會視為新帳號重新建立；若您希望永久封鎖對方登入，建議改用「🚫 停用帳號」或至 Firebase Console 刪除帳號本體。`,
      confirmLabel: '確定移除紀錄',
      danger: true,
      onConfirm: async () => {
        setBusyId(member.userId);
        const res = await removeMemberRecordAndData(member.userId);
        setBusyId('');
        if (res.ok) {
          showToast(res.message);
          await loadMembers();
        } else {
          setErrorMsg(res.message);
        }
      },
    });
  };

  const firebaseUsersConsoleUrl = `https://console.firebase.google.com/project/${getFirebaseProjectId()}/authentication/users`;

  return (
    <section className="space-y-5">
      {/* 統計摘要 KPI 卡 */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">總註冊會員數</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-white border border-blue-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-blue-700">Google 登入會員</div>
          <div className="text-2xl font-extrabold text-blue-700 mt-0.5">{stats.googleCount}</div>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-700">啟用中</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-0.5">{stats.activeCount}</div>
        </div>
        <div className="bg-white border border-rose-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-bold text-rose-700">已停用</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-0.5">{stats.disabledCount}</div>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-3.5 shadow-xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-bold text-amber-800">會員雲端專案數</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-0.5">
            {stats.totalCloudProjects}
          </div>
        </div>
      </div>

      {/* 搜尋、篩選與重新整理列 */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="🔍 搜尋會員名稱、Email 或 UID..."
            className="flex-1 min-w-[180px] px-3 py-1.5 border border-slate-300 rounded-lg text-xs sm:text-sm focus:border-blue-600 focus:outline-none"
          />

          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold">
            {(
              [
                ['all', `全部 (${stats.total})`],
                ['active', `啟用 (${stats.activeCount})`],
                ['disabled', `停用 (${stats.disabledCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={loadMembers}
            className="bg-[#475569] hover:bg-[#334155] disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <span>🔄 {loading ? '讀取中...' : '重新整理'}</span>
          </button>

          <a
            href={firebaseUsersConsoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1"
          >
            <span>🔗 Firebase 後台</span>
          </a>
        </div>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold">
          ✅ {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold">
          ⚠️ {errorMsg}
        </div>
      )}

      {/* 會員列表 */}
      {loading && members.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          ⏳ 正在從 Firebase 雲端載入會員名冊...
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
          {members.length === 0
            ? '目前尚無任何註冊會員（當使用者透過 Google 或註冊帳號登入後會自動出現在這裡）。'
            : '找不到符合搜尋條件的會員。'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMembers.map((member) => {
            const isBusy = busyId === member.userId;
            return (
              <div
                key={member.userId}
                className={`bg-white border rounded-xl p-4 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  member.disabled
                    ? 'border-rose-300 bg-rose-50/30'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* 左側：頭像與會員資訊 */}
                <div className="flex items-start gap-3 min-w-0">
                  {member.avatarUrl ? (
                    <img
                      src={member.avatarUrl}
                      alt={member.username}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full border border-slate-300 shrink-0 object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-slate-700 text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {(member.username || '?').slice(0, 1).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {member.username}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                          member.provider === 'google'
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {member.provider === 'google' ? 'G Google 登入' : '🔑 一般帳密'}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                          member.disabled
                            ? 'bg-rose-100 text-rose-700 border border-rose-200'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {member.disabled ? '🚫 已停用' : '🟢 啟用中'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {member.email && <span className="font-medium">📧 {member.email}</span>}
                      <span className="font-mono text-[11px] text-slate-400">
                        ID: {member.userId}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>🧳 雲端專案：{member.projectCount ?? 0} 筆</span>
                      <span>📅 首次登入：{formatDateTime(member.createdAt)}</span>
                      <span>🕒 最後上線：{formatDateTime(member.lastLoginAt)}</span>
                    </div>
                  </div>
                </div>

                {/* 右側：管理者操作按鈕 */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleDisable(member)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      member.disabled
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {member.disabled ? '✅ 解除停用' : '🚫 停用帳號'}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleClearDataAndDisable(member)}
                    title="刪除該會員雲端全部專案並停用其登入權限"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    🗑️ 清資料並停用
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRemoveRecord(member)}
                    title="從名冊移除並刪除雲端資料"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    ✕ 移除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 管理者權限說明提醒 */}
      <div className="bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 leading-relaxed">
        <b>🛡️ 權限說明</b>：點選 <b>「🚫 停用帳號」</b> 或 <b>「🗑️ 清資料並停用」</b> 會立即在網站內阻擋該會員登入並自動登出；若要連同 Google 認證紀錄從 Firebase Authentication 徹底刪除，可點上方 <b>「🔗 Firebase 後台」</b> 進行帳號本體刪除。
      </div>

      {/* 確認視窗 */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 mb-2">
              {confirmAction.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-line leading-relaxed mb-5">
              {confirmAction.message}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmAction.onConfirm;
                  setConfirmAction(null);
                  await fn();
                }}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer shadow-xs ${
                  confirmAction.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
