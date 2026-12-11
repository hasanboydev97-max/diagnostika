import type { ReactNode } from 'react';

/** Kichik holat belgisi. Rang faqat ma'no uchun: to'g'ri — yashil, xato — qizil, faol — siyoh. */
type Tone = 'neutral' | 'ink' | 'tick' | 'pen';

const TONE: Record<Tone, string> = {
  neutral: 'bg-zinc-100 text-graphite',
  ink: 'bg-ink-soft text-ink',
  tick: 'bg-tick-soft text-tick',
  pen: 'bg-pen-soft text-pen',
};

export default function Badge({ tone = 'neutral', icon, children, className = '' }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[tone]} ${className}`}>
      {icon}
      {children}
    </span>
  );
}
