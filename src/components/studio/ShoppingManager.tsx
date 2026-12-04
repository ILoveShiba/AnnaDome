import React from 'react';
import { useGuideStore } from '../../store/useGuideStore';

export const ShoppingManager: React.FC<{
  isActive?: boolean;
  isOpen?: boolean;
  onToggleOpen?: () => void;
}> = ({ isActive = false, isOpen = false, onToggleOpen }) => {
  const tripType = useGuideStore((s) => s.tripType) || 'international';
  const shopping = useGuideStore((s) => s.shopping);
  const addShopping = useGuideStore((s) => s.addShopping);
  const updateShopping = useGuideStore((s) => s.updateShopping);
  const deleteShopping = useGuideStore((s) => s.deleteShopping);
  const isDomestic = tripType === 'domestic';

  return (
    <details
      id="studio-sec-5"
      open={isOpen}
      data-sync-section
      data-sync-id="sync-shopping"
      className={`group rounded-lg overflow-hidden mb-2 transition-all duration-150 ${
        isActive
          ? 'bg-[#fffcf9] border-2 border-[#c86d51] ring-2 ring-[#c86d51]/25 shadow-md'
          : 'bg-white border border-[#dcd7d0] shadow-2xs'
      }`}
    >
      <summary
        onClick={(e) => {
          if (onToggleOpen) {
            e.preventDefault();
            onToggleOpen();
          }
        }}
        className={`list-none cursor-pointer select-none flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
          isActive
            ? 'bg-[#334155] text-[#fde68a]'
            : 'bg-[#475569] hover:bg-[#3b495c] text-[#f8fafc]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="text-[14px] leading-tight font-bold border-l-4 border-[#c86d51] pl-2 truncate">
            購物採買清單
          </div>
          {isActive && (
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
        <div id="shoppingContainer" className="space-y-1.5 mb-1.5">
          {shopping.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap gap-1.5 items-center p-1.5 rounded-md border border-[#e2ded9] bg-[#fcfbf9] transition-all focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-400/45 focus-within:bg-white focus-within:shadow-sm"
            >
              <input
                type="text"
                value={item.cat}
                placeholder={isDomestic ? '品項 (例：連得堂煎餅 / 在地伴手禮)' : '品項 (例：1. 合利他命)'}
                onChange={(e) => updateShopping(item.id, { cat: e.target.value })}
                className="flex-[0.35] min-w-[140px] px-2 py-1 border border-slate-300 rounded-md text-[13.5px] leading-snug bg-white"
              />
              <input
                type="text"
                value={item.desc}
                placeholder={isDomestic ? '購買地點與預訂／限量提醒' : '購買地點與退稅提醒'}
                onChange={(e) => updateShopping(item.id, { desc: e.target.value })}
                className="flex-[0.6] min-w-[180px] px-2 py-1 border border-slate-300 rounded-md text-[13.5px] leading-snug bg-white"
              />
              <button
                type="button"
                onClick={() => deleteShopping(item.id)}
                className="bg-red-600 hover:bg-red-700 text-white px-2 py-1 rounded-md text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addShopping}
          className="bg-[#c86d51] hover:bg-[#b55e43] text-white px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors"
        >
          + 新增購物項目
        </button>
      </div>
    </details>
  );
};
