/**
 * SuperAdmin uchun umumiy UI bo'laklari (sahifaning minimal qora-oq uslubida).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X } from 'lucide-react';
import type { Plan, SubState } from './api';

export function SectionHeader({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between border-b border-black/10 pb-6 mb-6 gap-6">
      <div>
        <h2 className="text-xs font-semibold tracking-[0.3em] uppercase text-gray-500">{title}</h2>
        {hint && <p className="text-xs text-gray-400 leading-relaxed max-w-sm mt-2">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full md:w-72">
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full border-b border-black/20 pb-2 pr-7 bg-transparent text-base focus:outline-none focus:border-black transition-colors placeholder:text-gray-300"
      />
      <Search className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" strokeWidth={1.5} />
    </div>
  );
}

export function FilterChips<T extends string>({ options, value, onChange }: {
  options: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2 mb-6">
      {options.map(o => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={`text-[11px] font-semibold uppercase tracking-wider px-3 py-1.5 rounded-full border transition-colors ${
              active ? 'bg-black text-white border-black' : 'border-black/10 text-gray-500 hover:border-black/40 hover:text-black'
            }`}
          >
            {o.label}
            {o.count !== undefined && <span className={`ml-1.5 ${active ? 'text-white/60' : 'text-gray-300'}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 md:py-20 px-4 text-center">
      <div className="w-12 h-12 rounded-full border border-black/10 flex items-center justify-center mb-5">
        <Search className="w-5 h-5 text-gray-400" strokeWidth={1.5} />
      </div>
      <p className="text-gray-500">{message}</p>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col animate-pulse" aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center justify-between border-b border-black/10 py-5">
          <div className="flex flex-col gap-2">
            <div className="h-4 w-48 bg-black/10 rounded" />
            <div className="h-3 w-32 bg-black/5 rounded" />
          </div>
          <div className="h-4 w-16 bg-black/10 rounded" />
        </div>
      ))}
    </div>
  );
}

export function Th({ children, align = 'left' }: { children: ReactNode; align?: 'left' | 'right' }) {
  return (
    <th className={`py-3 border-b border-black/10 text-[10px] font-semibold text-gray-400 uppercase tracking-widest ${align === 'right' ? 'text-right pr-2' : 'pr-6'}`}>
      {children}
    </th>
  );
}

const PLAN_LABEL: Record<Plan, string> = { free: 'Free', standard: 'Standard', premium: 'Premium' };

export function PlanBadge({ plan }: { plan: Plan }) {
  const cls = plan === 'premium'
    ? 'text-white bg-black border-black'
    : plan === 'standard'
      ? 'text-black border-black/60 bg-black/5'
      : 'text-gray-400 border-black/10';
  return (
    <span className={`inline-block text-[10px] uppercase tracking-[0.2em] font-bold px-3 py-1 rounded-full border ${cls}`}>
      {PLAN_LABEL[plan] || plan}
    </span>
  );
}

// Holat ranglari faqat holat uchun (rang + matn birga, hech qachon faqat rang emas)
const STATE: Record<SubState, { label: string; cls: string }> = {
  pending: { label: 'Kutilmoqda', cls: 'text-amber-700 border-amber-500/40 bg-amber-500/10' },
  active: { label: 'Faol', cls: 'text-emerald-700 border-emerald-600/30 bg-emerald-500/10' },
  expiring: { label: 'Tugayapti', cls: 'text-orange-700 border-orange-500/40 bg-orange-500/10' },
  expired: { label: 'Tugagan', cls: 'text-rose-700 border-rose-500/30 bg-rose-500/10' },
  free: { label: 'Bepul', cls: 'text-gray-400 border-black/10' },
};

export function StateBadge({ state }: { state: SubState }) {
  const s = STATE[state];
  return (
    <span className={`inline-block text-[10px] uppercase tracking-[0.15em] font-bold px-3 py-1 rounded-full border ${s.cls}`}>
      {s.label}
    </span>
  );
}

/** Ko'p qatorli ro'yxatlar uchun: avval N ta, keyin "Ko'proq". */
export function useVisibleCount(total: number, step = 50, resetKey?: unknown) {
  const [visible, setVisible] = useState(step);
  useEffect(() => setVisible(step), [resetKey, step]);
  return { visible: Math.min(visible, total), hasMore: visible < total, showMore: () => setVisible(v => v + step) };
}

export function ShowMore({ hasMore, onClick, shown, total }: { hasMore: boolean; onClick: () => void; shown: number; total: number }) {
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between pt-6 text-xs text-gray-400">
      <span>{shown} / {total} ko'rsatilmoqda</span>
      {hasMore && (
        <button onClick={onClick} className="font-semibold uppercase tracking-wider text-black border-b border-black pb-0.5 hover:text-gray-500 hover:border-gray-500">
          Ko'proq ko'rsatish
        </button>
      )}
    </div>
  );
}

/** Tasdiqlash oynasi — Esc yopadi, fokus birinchi tugmaga o'tadi. */
export function Dialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>('input, select, button[data-autofocus]')?.focus(), 50);
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={e => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-black/10 p-6 md:p-8"
            initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex items-start justify-between mb-6">
              <h3 className="text-xl font-medium tracking-tight">{title}</h3>
              <button onClick={onClose} aria-label="Yopish" className="p-1 -m-1 text-gray-400 hover:text-black">
                <X className="w-5 h-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const btn = {
  primary: 'px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  secondary: 'px-4 py-2.5 rounded-xl border border-black/15 hover:border-black/40 text-black font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40',
  danger: 'px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs tracking-wide uppercase transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  icon: 'p-2 rounded-xl border border-black/10 text-gray-400 hover:text-black hover:border-black/30 transition-colors',
};
