import { useState, useEffect } from 'react';

type AccordionCommandListener = (
  open: boolean,
  targetId?: string,
  exclusiveGroup?: string
) => void;
const commandListeners = new Set<AccordionCommandListener>();

/**
 * 全域控制所有折疊面板展開或收合（供「全部展開 / 全部收合」與列印前呼叫）
 */
export const setAllAccordionsOpen = (open: boolean): void => {
  commandListeners.forEach((fn) => fn(open));
};

/**
 * 精準展開或收合指定 ID 的折疊面板
 */
export const setAccordionOpenById = (targetId: string, open: boolean): void => {
  if (!targetId) return;
  commandListeners.forEach((fn) => fn(open, targetId));
};

/**
 * 手風琴互斥展開：在同一個 exclusiveGroup 中只展開 activeId，其餘同層自動收合
 */
export const setAccordionExclusiveInGroup = (
  exclusiveGroup: string,
  activeId: string
): void => {
  if (!exclusiveGroup || !activeId) return;
  commandListeners.forEach((fn) => fn(true, activeId, exclusiveGroup));
};

export const useAccordionSync = (
  defaultOpen = false,
  accordionId?: string,
  accordionGroup?: string
): [boolean, (val: boolean) => void] => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    const handler: AccordionCommandListener = (open, targetId, exclusiveGroup) => {
      if (exclusiveGroup) {
        if (accordionGroup === exclusiveGroup && accordionId) {
          setIsOpen(accordionId === targetId ? open : false);
        }
        return;
      }
      if (!targetId || (accordionId && targetId === accordionId)) {
        setIsOpen(open);
      }
    };
    commandListeners.add(handler);
    return () => {
      commandListeners.delete(handler);
    };
  }, [accordionId, accordionGroup]);

  return [isOpen, setIsOpen];
};

/**
 * 無痕列印與 PDF 匯出服務：
 * 1. 觸發 React 狀態將所有折疊面板展開，並記錄原本展開狀態
 * 2. 配合 @media print 純 CSS 規則強制顯示所有 .accordion-content
 * 3. 列印視窗關閉 (afterprint) 後恢復原本折疊狀態
 */
export const exportGuideToPdf = (): void => {
  const accordionEls = Array.from(
    document.querySelectorAll<HTMLElement>('[data-accordion-open]')
  );
  const previousStates = accordionEls.map(
    (el) => el.getAttribute('data-accordion-open') === 'true'
  );

  setAllAccordionsOpen(true);

  let restored = false;
  const restoreStates = () => {
    if (restored) return;
    restored = true;
    const anyWasOpen = previousStates.some(Boolean);
    if (!anyWasOpen) {
      setAllAccordionsOpen(false);
    }
    window.removeEventListener('afterprint', restoreStates);
  };

  window.addEventListener('afterprint', restoreStates, { once: true });

  requestAnimationFrame(() => {
    setTimeout(() => {
      window.print();
    }, 100);
  });
};
