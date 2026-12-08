import { useEffect, useState } from 'react';

/** Ko'p qatorli ro'yxatlar uchun: avval N ta, keyin "Ko'proq". */
export function useVisibleCount(total: number, step = 50, resetKey?: unknown) {
  const [visible, setVisible] = useState(step);
  useEffect(() => setVisible(step), [resetKey, step]);
  return { visible: Math.min(visible, total), hasMore: visible < total, showMore: () => setVisible(v => v + step) };
}

/** Tugma uslublari */
export const btn = {
  primary: 'px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  secondary: 'px-4 py-2.5 rounded-xl border border-black/15 hover:border-black/40 text-black font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40',
  danger: 'px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  icon: 'p-2 rounded-xl border border-black/10 text-gray-400 hover:text-black hover:border-black/30 transition-colors',
};
