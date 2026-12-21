import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Volume2, VolumeX } from 'lucide-react';
import GameIcon from './GameIcon';
import { gameMeta } from './gameCatalog';
import { activeStage } from '../../../lib/journey';

interface GameHeaderProps {
  gameId: string;
  /** Ovoz holati va almashtirgich — o'yinning o'z holati (gameSound bilan sinxron) */
  muted?: boolean;
  onToggleMute?: () => void;
  /** O'ng tomonda: ball, jonlar, taymer va h.k. */
  children?: ReactNode;
  /** Orqaga tugmasi manzili (standart — o'yinlar portali) */
  backTo?: string;
}

/**
 * Barcha o'yinlar uchun yagona sarlavha: orqaga, o'yin ikonkasi va nomi, ovoz tugmasi
 * va o'yinning o'z ko'rsatkichlari. Telefonda nom qisqaradi, hech narsa ekrandan chiqmaydi.
 */
export default function GameHeader({ gameId, muted, onToggleMute, children, backTo = '/games' }: GameHeaderProps) {
  const navigate = useNavigate();
  const meta = gameMeta(gameId);
  // Yo'ldan boshlangan bo'lsa: bosqich raqami ko'rinadi, orqaga — yo'lga
  const stage = activeStage();
  const inStage = stage?.gameId === gameId ? stage : undefined;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-3 sm:px-6">
        <button
          onClick={() => navigate(backTo)}
          className="group flex h-10 items-center gap-1 rounded-xl pl-1.5 pr-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          aria-label={inStage ? "Yo'lga qaytish" : "O'yinlar ro'yxatiga qaytish"}
        >
          <ChevronLeft className="h-5 w-5 transition-transform group-hover:-translate-x-0.5" />
          <span className="hidden sm:inline">{inStage ? "Yo'l" : "O'yinlar"}</span>
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <GameIcon gameId={gameId} size="sm" />
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-semibold leading-tight tracking-tight text-slate-900">{meta?.title || ''}</h1>
            {inStage ? <p className="truncate text-xs font-semibold text-ink">{inStage.id}-bosqich</p> : meta?.tag && <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.tag}</p>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {children}
          {onToggleMute && (
            <button
              onClick={onToggleMute}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                muted ? 'border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
              aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
              aria-pressed={muted}
              title={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
            >
              {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

/** Sarlavhadagi ko'rsatkich (ball, jon, vaqt) uchun yagona "chip" */
export function HeaderStat({ icon, children, tone = 'default' }: { icon?: ReactNode; children: ReactNode; tone?: 'default' | 'warn' | 'good' }) {
  const tones = {
    default: 'border-slate-200 bg-white text-slate-900',
    warn: 'border-rose-200 bg-rose-50 text-rose-700',
    good: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  };
  return (
    <div className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold tabular-nums ${tones[tone]}`}>
      {icon}
      {children}
    </div>
  );
}
