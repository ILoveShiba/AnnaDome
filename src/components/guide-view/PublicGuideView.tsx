import React, { useEffect, useState, useCallback } from 'react';
import { GuideContainer } from './GuideContainer';
import { exportGuideToPdf, setAllAccordionsOpen } from '../../services/pdfExport';
import { downloadSingleHtml } from '../../services/singleFileCompiler';
import { fetchPublicReadOnlyGuide } from '../../services/publicShare';
import { useGuideStore } from '../../store/useGuideStore';
import { TravelGuideData } from '../../types/guide';

export interface PublicGuideViewProps {
  shareId: string;
}

/**
 * 免登入全版唯讀旅遊手冊檢視器（透過 ?view=<shareId> 直接開啟）
 * - 完全跳過登入與註冊流程，僅以記憶體載入手冊供翻閱、下載 PDF 與下載離線網頁
 * - 不寫入 localStorage，不影響任何使用者本地專案資料
 */
export const PublicGuideView: React.FC<PublicGuideViewProps> = ({ shareId }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [loadedGuide, setLoadedGuide] = useState<TravelGuideData | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>('');

  const guideTitle = useGuideStore((s) => s.guideTitle);

  const loadGuide = useCallback(
    async (silent = false) => {
      if (!silent) {
        if (!loadedGuide) setLoading(true);
        else setRefreshing(true);
        setErrorMsg('');
      }
      const res = await fetchPublicReadOnlyGuide(shareId);
      if (!res.ok || !res.guideData) {
        if (!silent) {
          setErrorMsg(res.message || '找不到此旅遊手冊。');
          setLoadedGuide(null);
          setLoading(false);
          setRefreshing(false);
        }
        return;
      }

      const g = res.guideData;
      const isInitialLoad = !loadedGuide;
      setLoadedGuide(g);
      if (res.updatedAt) {
        try {
          const dt = new Date(res.updatedAt);
          if (!isNaN(dt.getTime())) {
            setLastUpdatedLabel(
              dt.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
            );
          }
        } catch {}
      }

      // 僅更新記憶體內狀態供唯讀預覽元件渲染，完全不寫入 localStorage
      useGuideStore.setState({
        tripType: g.tripType || 'international',
        guideTitle: g.guideTitle || '',
        guideSubtitle: g.guideSubtitle || '',
        guideSummary: g.guideSummary || '',
        companions: g.companions || '',
        startDate: g.startDate || '',
        endDate: g.endDate || '',
        coverUrl: g.coverUrl || '',
        flights: Array.isArray(g.flights) ? g.flights : [],
        flightInTime: g.flightInTime || '',
        flightInNo: g.flightInNo || '',
        flightInDep: g.flightInDep || '',
        flightInArr: g.flightInArr || '',
        flightOutTime: g.flightOutTime || '',
        flightOutNo: g.flightOutNo || '',
        flightOutDep: g.flightOutDep || '',
        flightOutArr: g.flightOutArr || '',
        hotels: Array.isArray(g.hotels) ? g.hotels : [],
        days: Array.isArray(g.days) ? g.days : [],
        shopping: Array.isArray(g.shopping) ? g.shopping : [],
        coupons: Array.isArray(g.coupons) ? g.coupons : [],
        docs: Array.isArray(g.docs) ? g.docs : [],
        generalNote: g.generalNote || '',
        firebaseDbUrl: '',
        firebaseRoomId: shareId,
        isCoEditing: false,
      });

      try {
        document.title = `${g.guideTitle || '旅遊手冊'} | 唯讀手冊`;
      } catch {}

      setLoading(false);
      setRefreshing(false);
      if (isInitialLoad) {
        setTimeout(() => {
          setAllAccordionsOpen(false);
        }, 60);
      }
    },
    [shareId, loadedGuide]
  );

  useEffect(() => {
    loadGuide(false);
  }, [shareId]);

  // 切回分頁（手機喚醒 Safari）或每 30 秒靜默檢查最新版本，自動更新手冊內容
  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        loadGuide(true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadGuide(true);
      }
    }, 30000);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(timer);
    };
  }, [loadGuide]);

  const handleDownloadPdf = () => {
    exportGuideToPdf();
  };

  const handleDownloadHtml = () => {
    if (!loadedGuide) return;
    downloadSingleHtml({
      ...loadedGuide,
      firebaseDbUrl: '',
      firebaseRoomId: '',
    });
  };

  return (
    <div
      id="preview-modal-overlay"
      className="min-h-[100dvh] bg-[#f7f6f3] flex flex-col w-full"
    >
      <div
        id="preview-modal-dialog"
        className="w-full flex-1 flex flex-col bg-[#f7f6f3]"
      >
        {/* 頂部常駐置頂標題列（原生頁面捲動，iPhone Safari 往下滑可自動收合網址列） */}
        <div className="sticky top-0 z-40 bg-[#0f172a] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base font-bold text-[#f4d068] truncate">
              {loading ? '載入旅遊手冊中...' : guideTitle || '旅遊手冊'}
            </span>
            <span className="text-[11px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full border border-slate-700 whitespace-nowrap shrink-0">
              唯讀
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!loading && !errorMsg && (
              <>
                <button
                  type="button"
                  onClick={() => setAllAccordionsOpen(true)}
                  title="展開全部章節"
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer"
                >
                  全展開
                </button>
                <button
                  type="button"
                  onClick={() => setAllAccordionsOpen(false)}
                  title="收合全部章節"
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer"
                >
                  全收合
                </button>
              </>
            )}
            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadGuide(false)}
              title={
                lastUpdatedLabel
                  ? `重新讀取最新手冊內容（最後更新 ${lastUpdatedLabel}）`
                  : '重新讀取最新手冊內容'
              }
              className="bg-slate-800 hover:bg-slate-700 disabled:opacity-55 text-slate-200 border border-slate-700 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer"
            >
              {refreshing ? '⏳ 更新中' : '🔄 更新'}
            </button>
          </div>
        </div>

        {/* 中間內容區（選項 A：全版畫面＋內容寬版置中 max-w-5xl） */}
        <div
          id="preview-modal-body"
          className="flex-1 px-3 py-3 sm:px-6 sm:py-4"
        >
          <div className="max-w-5xl mx-auto">
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs mt-6">
                <div className="text-2xl mb-2">✈️</div>
                <div className="text-sm font-bold text-slate-700">
                  正在載入旅遊手冊，請稍候...
                </div>
              </div>
            ) : errorMsg ? (
              <div className="bg-white border border-rose-200 rounded-2xl p-10 text-center shadow-xs mt-6 space-y-3">
                <div className="text-3xl">📭</div>
                <div className="text-base font-bold text-slate-900">無法開啟此旅遊手冊</div>
                <p className="text-sm text-rose-700">{errorMsg}</p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadGuide(false)}
                    className="px-4 py-2 rounded-xl bg-[#475569] hover:bg-[#334155] text-white text-xs font-bold cursor-pointer"
                  >
                    🔄 重新載入
                  </button>
                  <a
                    href={window.location.origin + window.location.pathname}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    前往系統首頁
                  </a>
                </div>
              </div>
            ) : (
              <GuideContainer isEditable={false} isModalView={true} />
            )}
          </div>
        </div>

        {/* 底部操作列：隨頁面自然置底並保留 iPhone 底部安全距離，絕不被 Safari 懸浮網址列擋住 */}
        {!loading && !errorMsg && (
          <div className="bg-white border-t border-slate-200 px-3 sm:px-4 pt-3 preview-safe-bottom flex items-center justify-center gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex-1 max-w-xs py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-slate-700 hover:bg-slate-800 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-xs"
            >
              📄 下載 PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="flex-1 max-w-xs py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-[#1a2a3a] hover:bg-[#0f172a] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-xs"
            >
              💾 下載網頁
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
