import { Lock, type LucideIcon } from 'lucide-react';
import { gameMeta } from './gameCatalog';

const SIZES = {
  xs: { box: 'w-6 h-6 rounded-lg', icon: 13 },
  sm: { box: 'w-9 h-9 rounded-xl', icon: 18 },
  md: { box: 'w-12 h-12 rounded-2xl', icon: 24 },
  lg: { box: 'w-16 h-16 rounded-[1.25rem]', icon: 30 },
  xl: { box: 'w-20 h-20 rounded-[1.5rem]', icon: 36 },
} as const;

interface GameIconProps {
  gameId?: string;
  /** Katalogda bo'lmagan joylar uchun to'g'ridan-to'g'ri ikonka va gradient */
  icon?: LucideIcon;
  gradient?: string;
  size?: keyof typeof SIZES;
  locked?: boolean;
  className?: string;
}

/**
 * Premium ikonka plitkasi: kategoriya gradienti, yuqoridan yengil yorug'lik (glass highlight),
 * ingichka ichki chegara va oq chiziqli ikonka. Emoji o'rniga hamma joyda shu ishlatiladi.
 */
export default function GameIcon({ gameId, icon, gradient, size = 'md', locked = false, className = '' }: GameIconProps) {
  const meta = gameId ? gameMeta(gameId) : undefined;
  const Icon = locked ? Lock : icon || meta?.icon;
  const bg = locked ? 'from-slate-200 to-slate-300' : gradient || meta?.gradient || 'from-slate-600 to-slate-800';
  const s = SIZES[size];

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 ${s.box} bg-gradient-to-br ${bg} flex items-center justify-center overflow-hidden
        shadow-[0_6px_16px_-6px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] ring-1 ring-inset ring-white/20 ${className}`}
    >
      {/* Yuqori yarmidagi yumshoq yorug'lik */}
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
      {Icon && <Icon size={s.icon} strokeWidth={2} className={`relative ${locked ? 'text-slate-500' : 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]'}`} />}
    </div>
  );
}
