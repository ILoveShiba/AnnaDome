import React, { useState, useEffect } from 'react';
import { Compass, Lock, User, LogIn, UserPlus, Users } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import {
  signInWithGoogle,
  consumePendingGoogleRedirect,
  isFileProtocolEnv,
  isInAppWebViewEnv,
} from '../../services/firebaseAuth';

export interface LoginViewProps {
  invitedRoomId?: string | null;
  onAuthSuccess: (userId: string, isGuest?: boolean) => void;
}

const GoogleLogoSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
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
);

export const LoginView: React.FC<LoginViewProps> = ({
  invitedRoomId,
  onAuthSuccess,
}) => {
  const hasInvite = Boolean(invitedRoomId && invitedRoomId.trim());
  const [tab, setTab] = useState<'guest' | 'login' | 'register'>(
    hasInvite ? 'guest' : 'login'
  );
  const [guestName, setGuestName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const loginAsGuest = useAuthStore((s) => s.loginAsGuest);
  const loginWithGoogleProfile = useAuthStore((s) => s.loginWithGoogleProfile);
  const authBannerMessage = useAuthStore((s) => s.authBannerMessage);
  const clearAuthBannerMessage = useAuthStore((s) => s.clearAuthBannerMessage);

  const isFileEnv = isFileProtocolEnv();
  const isWebViewEnv = isInAppWebViewEnv();

  useEffect(() => {
    if (hasInvite) {
      setTab('guest');
    }
  }, [hasInvite]);

  useEffect(() => {
    if (authBannerMessage) {
      setErrorMsg(authBannerMessage);
      clearAuthBannerMessage();
    }
  }, [authBannerMessage, clearAuthBannerMessage]);

  // 若手機瀏覽器剛從 Google Redirect 登入返回，自動完成登入流程
  useEffect(() => {
    let active = true;
    consumePendingGoogleRedirect().then(async (res) => {
      if (!active || !res) return;
      if (!res.ok) {
        if (!res.cancelled) setErrorMsg(res.message);
        return;
      }
      if (res.profile) {
        setIsGoogleLoading(true);
        const authRes = await loginWithGoogleProfile(res.profile);
        setIsGoogleLoading(false);
        if (!authRes.ok) {
          setErrorMsg(authRes.message);
          return;
        }
        if (authRes.user) {
          onAuthSuccess(authRes.user.userId, false);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setIsGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        if (!res.cancelled) {
          setErrorMsg(res.message);
        }
        setIsGoogleLoading(false);
        return;
      }
      if (res.redirecting) {
        return;
      }
      if (res.profile) {
        const authRes = await loginWithGoogleProfile(res.profile);
        if (!authRes.ok) {
          setErrorMsg(authRes.message);
          setIsGoogleLoading(false);
          return;
        }
        if (authRes.user) {
          onAuthSuccess(authRes.user.userId, false);
        }
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (tab === 'guest' && hasInvite && invitedRoomId) {
      const res = loginAsGuest(guestName, invitedRoomId);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      const user = useAuthStore.getState().currentUser;
      if (user) {
        onAuthSuccess(user.userId, true);
      }
      return;
    }

    const res = tab === 'login' ? login(username, password) : register(username, password);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }

    const user = useAuthStore.getState().currentUser;
    if (user) {
      onAuthSuccess(user.userId, false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#0d1b2a] to-[#1b263b] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-2xl">
        {/* Brand Header */}
        <div className="text-center mb-5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <Compass className="w-7 h-7" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {hasInvite ? '✈️ 旅伴行程共編室' : '✈️ 旅遊手冊管理中心'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {hasInvite
              ? '您已受邀共同編輯此旅遊專案，請選擇加入方式'
              : '登入專屬帳號，管理你個人的旅遊專案與全域儲存設定'}
          </p>
        </div>

        {/* 若是透過單一專案「🔗 複製此專案共編連結 (?room=xxx)」進入，顯示醒目共編邀請提示 */}
        {hasInvite && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs leading-relaxed">
            <div className="font-bold text-amber-950 mb-0.5">
              🤝 單一專案共編邀請（房間代碼：{invitedRoomId}）
            </div>
            <div>
              可選擇以 <b>「訪客方式（僅需設定名稱）」</b> 直接進入編輯此專案，或以 <b>「帳號登入／註冊帳號」</b> 將此專案加入您的個人大廳！
            </div>
          </div>
        )}

        {/* Mode Switch Tabs */}
        <div
          className={`grid ${
            hasInvite ? 'grid-cols-3' : 'grid-cols-2'
          } gap-1.5 bg-slate-100 p-1 rounded-xl mb-5`}
        >
          {hasInvite && (
            <button
              type="button"
              onClick={() => {
                setTab('guest');
                setErrorMsg('');
              }}
              className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                tab === 'guest'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>訪客共編</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setTab('login');
              setErrorMsg('');
            }}
            className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
              tab === 'login'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>帳號登入</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('register');
              setErrorMsg('');
            }}
            className={`py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
              tab === 'register'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>註冊新帳號</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'guest' && hasInvite ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                您的訪客名稱（必填，供共編顯示識別）
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="請輸入您的名稱或暱稱（例：阿明）"
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:border-emerald-600 focus:outline-none"
                  required
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                🔒 訪客模式僅會開啟此受邀的單一旅遊專案，不會進入大廳亦無法檢視其他專案。
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  帳號 (Username)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="請輸入您的帳號名稱"
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  登入密碼 (Password)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="請輸入密碼"
                    className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:border-blue-600 focus:outline-none"
                    required
                  />
                </div>
              </div>
            </>
          )}

          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2.5 rounded-xl">
              ⚠️ {errorMsg}
            </div>
          )}

          <button
            type="submit"
            className={`w-full py-2.5 px-4 rounded-xl text-white font-bold text-sm transition-colors cursor-pointer shadow-sm ${
              tab === 'guest' && hasInvite
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {tab === 'guest' && hasInvite
              ? '👋 以訪客身分進入共編此專案'
              : tab === 'login'
                ? hasInvite
                  ? '🚀 登入帳號並加入此共編專案'
                  : '🚀 登入進入我的專案大廳'
                : hasInvite
                  ? '✨ 註冊新帳號並加入此共編專案'
                  : '✨ 註冊新帳號並建立個人大廳'}
          </button>

          {hasInvite && tab !== 'register' && (
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setErrorMsg('');
              }}
              className="w-full py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold transition-colors cursor-pointer"
            >
              ✨ 還沒有帳號？點此註冊新帳號（永久保存此共編專案）
            </button>
          )}
        </form>

        {/* Google 帳號快速登入區塊（含 file:// 與 LINE/IG WebView 友善防呆） */}
        <div className="mt-4">
          <div className="relative flex items-center justify-center my-3">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-2.5 text-[11px] font-semibold text-slate-400 whitespace-nowrap">
              或使用 Google 帳號快速登入
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <button
            type="button"
            disabled={isGoogleLoading || isFileEnv}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 disabled:opacity-55 disabled:cursor-not-allowed border border-slate-300 text-slate-700 font-bold text-sm transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-2.5"
          >
            <GoogleLogoSvg className="w-4 h-4 shrink-0" />
            <span>
              {isGoogleLoading
                ? '正在連線 Google 登入...'
                : hasInvite
                  ? '使用 Google 帳號登入並加入共編'
                  : '使用 Google 帳號登入（自動跨裝置同步）'}
            </span>
          </button>

          {isFileEnv && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
              ℹ️ 本機雙擊開檔 (file://) 不支援 Google 登入，請改用網站網址或上方帳密登入。
            </p>
          )}
          {!isFileEnv && isWebViewEnv && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
              ℹ️ 偵測到 LINE / IG / FB 內建瀏覽器，若要使用 Google 登入請點右上角「⋯」改以 Chrome / Safari 開啟。
            </p>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <div>
            💡 <b>提示</b>：使用 <b>Google 登入</b> 免記密碼且預設支援跨裝置雲端同步；受邀共編旅伴亦可直接以「訪客共編」加入單一專案。
          </div>
          <div>
            🔒 <b>專案權限獨立隔離</b>：每個帳號登入後皆擁有各自獨立的專案大廳；共編連結僅針對該單一特定專案開放共同編輯。
          </div>
        </div>
      </div>
    </div>
  );
};
