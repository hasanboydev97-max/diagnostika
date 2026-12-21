/**
 * O'yin ichidagi umumiy ekranlar: o'quv yo'li bilan bir uslubda (daftar katagi, yirik bosiladigan tugmalar,
 * Clash Display sarlavhalar). Rang o'yinning yo'ldagi bo'limidan olinadi, shuning uchun o'yin yo'l bilan bir xil ko'rinadi.
 */
import { useEffect, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Heart, Lock, Star, Check, X, Timer } from 'lucide-react';
import GameHeader from '../ui/GameHeader';
import GameIcon from '../ui/GameIcon';
import { gameMeta } from '../ui/gameCatalog';
import { SECTIONS, STAGES } from '../../../lib/journey';
import { PressButton } from '../journey/PressButton';

export const PAPER = {
  backgroundColor: '#F7F9FC',
  backgroundImage: 'linear-gradient(#E4EAF4 1px, transparent 1px), linear-gradient(90deg, #E4EAF4 1px, transparent 1px)',
  backgroundSize: '28px 28px',
};

/** O'yin rangi: yo'ldagi bo'lim rangi */
export function gameTheme(gameId: string) {
  const sec = SECTIONS.find(s => s.id === STAGES.find(x => x.gameId === gameId)?.section) || SECTIONS[0];
  return { color: sec.color, lip: sec.lip, soft: sec.soft };
}

// ── Ekran ──────────────────────────────────────────────────

interface ScreenProps {
  gameId: string;
  muted?: boolean;
  onToggleMute?: () => void;
  headerExtra?: ReactNode;
  children: ReactNode;
  /** Kengroq o'yin maydoni (karta to'ri va h.k.) */
  wide?: boolean;
}

export function GameScreen({ gameId, muted, onToggleMute, headerExtra, children, wide }: ScreenProps) {
  return (
    <div className="flex min-h-[100dvh] flex-col font-sans text-graphite" style={PAPER}>
      <GameHeader gameId={gameId} muted={muted} onToggleMute={onToggleMute}>{headerExtra}</GameHeader>
      <main className={`mx-auto flex w-full flex-1 flex-col items-center px-4 pb-10 pt-6 sm:pt-10 ${wide ? 'max-w-4xl' : 'max-w-2xl'}`}>
        {children}
      </main>
    </div>
  );
}

/** Oq karta: o'yin ichidagi asosiy blok */
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`w-full rounded-[24px] border-2 border-line bg-white ${className}`}>{children}</div>;
}

// ── Start ──────────────────────────────────────────────────

interface StartProps {
  gameId: string;
  intro: string;
  name: string;
  onName: (v: string) => void;
  /** Ism maydonidan keyingi qism: rekord, bosqichlar ro'yxati va h.k. */
  children?: ReactNode;
  /** Asosiy tugma (bosqichlar ro'yxati bo'lsa — berilmaydi) */
  startLabel?: string;
  onStart?: () => void;
  secondary?: { label: string; onClick: () => void };
}

export function StartPanel({ gameId, intro, name, onName, children, startLabel, onStart, secondary }: StartProps) {
  const meta = gameMeta(gameId);
  const t = gameTheme(gameId);
  return (
    <Panel className="max-w-lg p-6 sm:p-8">
      <form onSubmit={e => { e.preventDefault(); if (name.trim()) onStart?.(); }}>
        <div className="flex items-center gap-4">
          <GameIcon gameId={gameId} size="lg" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{meta?.title}</h1>
            <p className="text-sm text-muted">{meta?.tag}</p>
          </div>
        </div>
        <p className="mt-4 text-base text-muted">{intro}</p>
        <label className="mt-6 block">
          <span className="mb-1.5 block text-sm font-semibold">Ism va familiya</span>
          <input
            value={name}
            onChange={e => onName(e.target.value)}
            maxLength={30}
            required
            placeholder="Ali Valiyev"
            autoComplete="name"
            className="h-13 w-full rounded-2xl border-2 border-line bg-paper px-4 text-base font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:border-ink focus:bg-white"
          />
        </label>
        {children}
        {onStart && (
          <PressButton type="submit" className="mt-6" color={t.color} lip={t.lip} disabled={!name.trim()}>{startLabel || "O'yinni boshlash"}</PressButton>
        )}
        {secondary && (
          <PressButton className="mt-3" variant="quiet" onClick={secondary.onClick} disabled={!name.trim()}>{secondary.label}</PressButton>
        )}
      </form>
    </Panel>
  );
}

/** Rekord yoki boshqa qisqa ma'lumot qatori */
export function InfoRow({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return <p className="mt-4 flex items-center gap-2 rounded-2xl bg-paper px-4 py-3 text-sm text-graphite">{icon}{children}</p>;
}

// ── Ichki bosqichlar ───────────────────────────────────────

export interface Level { level: number; name: string; detail: string }

interface LevelsProps {
  gameId: string;
  levels: Level[];
  unlocked: number;
  stars: Record<number, number>;
  disabled?: boolean;
  onPlay: (level: number) => void;
}

export function LevelList({ gameId, levels, unlocked, stars, disabled, onPlay }: LevelsProps) {
  const t = gameTheme(gameId);
  return (
    <div className="mt-6">
      <p className="mb-2 text-sm font-semibold">Bosqichni tanlang</p>
      <ol className="space-y-2.5">
        {levels.map(l => {
          const open = l.level <= unlocked;
          const st = stars[l.level] || 0;
          return (
            <li key={l.level}>
              <button
                type="button"
                disabled={!open || disabled}
                onClick={() => onPlay(l.level)}
                aria-label={`${l.level}-bosqich: ${l.name}. ${open ? (st ? `${st} yulduz` : 'ochiq') : 'yopiq'}`}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-line bg-white p-3 text-left transition-[transform,box-shadow] duration-75 enabled:hover:border-muted enabled:active:translate-y-[3px] enabled:active:shadow-none disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
                style={{ boxShadow: open ? '0 4px 0 #D5DCE6' : 'none', opacity: open ? 1 : 0.6 }}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-lg font-semibold"
                  style={open ? { backgroundColor: t.color, color: '#fff', boxShadow: `0 3px 0 ${t.lip}` } : { backgroundColor: '#E3E8F0', color: '#8D97A8' }}>
                  {open ? l.level : <Lock className="h-5 w-5" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-snug">{l.name}</span>
                  <span className="block text-sm text-muted">{l.detail}</span>
                </span>
                {open && (
                  <span className="flex shrink-0 gap-0.5" aria-hidden="true">
                    {[1, 2, 3].map(k => <Star key={k} className={`h-4 w-4 ${k <= st ? 'fill-[#F5B301] text-[#D99A00]' : 'fill-line text-line'}`} />)}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ── O'yin davomida ─────────────────────────────────────────

interface TopProps {
  gameId: string;
  /** Savol tartibi (0 dan) va jami — progress chizig'i. Jami berilmasa, chiziq qolgan vaqtni ko'rsatadi */
  index: number;
  total?: number;
  /** Chap pastdagi yozuv (standart: «N-savol, M tadan») */
  label?: string;
  lives?: number;
  maxLives?: number;
  timeLeft?: number;
  timeMax?: number;
}

/** Yuqori qator: savollar progressi (qalin chiziq), jonlar va taymer */
export function QuizTop({ gameId, index, total, label, lives, maxLives = 3, timeLeft, timeMax }: TopProps) {
  const t = gameTheme(gameId);
  const low = timeLeft !== undefined && timeMax !== undefined && timeLeft <= Math.max(3, Math.round(timeMax * 0.25));
  const byTime = total === undefined && timeLeft !== undefined && !!timeMax;
  const pct = byTime ? (timeLeft! / timeMax!) * 100 : (index / Math.max(1, total ?? 1)) * 100;
  return (
    <div className="w-full">
      <div className="flex items-center gap-3">
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-[#E3E8F0]" role="progressbar" aria-label={byTime ? 'Qolgan vaqt' : 'Savollar'} aria-valuemin={0} aria-valuemax={byTime ? timeMax : total} aria-valuenow={byTime ? timeLeft : index}>
          <div className={`relative h-full rounded-full ease-out ${byTime ? 'transition-[width] duration-1000 ease-linear' : 'transition-[width] duration-500'}`} style={{ width: `${Math.max(4, pct)}%`, backgroundColor: byTime && low ? '#C8312B' : t.color }}>
            <span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/30" aria-hidden="true" />
          </div>
        </div>
        {lives !== undefined && (
          <span className="flex items-center gap-1 text-base font-semibold tabular-nums text-pen" aria-label={`${lives} ta jon qoldi`}>
            <Heart className={`h-6 w-6 ${lives > 0 ? 'fill-pen text-pen' : 'fill-line text-line'}`} aria-hidden="true" />
            <span aria-hidden="true">{lives}<span className="text-sm font-normal text-muted">/{maxLives}</span></span>
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="font-semibold text-muted">{label ?? (total !== undefined ? `${Math.min(index + 1, total)}-savol, ${total} tadan` : '')}</span>
        {timeLeft !== undefined && (
          <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold tabular-nums ${low ? 'bg-pen-soft text-pen' : 'bg-white text-graphite'}`} aria-live={low ? 'polite' : 'off'}>
            <Timer className="h-4 w-4" aria-hidden="true" />{timeLeft} s
          </span>
        )}
      </div>
    </div>
  );
}

/** Savol kartasi */
export function PromptCard({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <Panel className="mt-5 flex min-h-[9rem] flex-col items-center justify-center p-6 text-center sm:p-8">
      {children}
      {hint && <p className="mt-2 text-sm text-muted">{hint}</p>}
    </Panel>
  );
}

export type OptionState = 'idle' | 'correct' | 'wrong' | 'dim';

interface OptionsProps {
  options: string[];
  /** Variantning holati (javobdan keyin) */
  stateOf: (opt: string) => OptionState;
  disabled?: boolean;
  onPick: (opt: string) => void;
  /** Uzun matnli variantlar — bitta ustunda */
  long?: boolean;
}

/** Javob variantlari: oq yirik tugmalar, 1–4 raqamlari bilan ham tanlanadi */
export function AnswerOptions({ options, stateOf, disabled, onPick, long }: OptionsProps) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const n = Number(e.key);
      if (n >= 1 && n <= options.length) { e.preventDefault(); onPick(options[n - 1]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, disabled, onPick]);

  return (
    <div className={`mt-5 grid w-full gap-3 ${long ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
      {options.map((opt, i) => {
        const st = stateOf(opt);
        const style = st === 'correct' ? { borderColor: '#1E7A46', backgroundColor: '#E6F4EC', color: '#13512E', boxShadow: '0 4px 0 #1E7A46' }
          : st === 'wrong' ? { borderColor: '#C8312B', backgroundColor: '#FCEBEA', color: '#8F1F1A', boxShadow: '0 4px 0 #C8312B' }
            : st === 'dim' ? { opacity: 0.55, boxShadow: '0 4px 0 #D5DCE6' }
              : { boxShadow: '0 4px 0 #D5DCE6' };
        return (
          <button
            key={`${opt}-${i}`}
            type="button"
            disabled={disabled}
            onClick={() => onPick(opt)}
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-line bg-white px-4 py-3 text-left text-lg font-semibold transition-[transform,box-shadow,background-color] duration-75 enabled:hover:bg-paper enabled:active:translate-y-[4px] enabled:active:!shadow-none disabled:cursor-default focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
            style={style}
          >
            <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-current text-sm opacity-50">{i + 1}</span>
            <span className="min-w-0 flex-1 break-words">{opt}</span>
            {st === 'correct' && <Check className="h-6 w-6 shrink-0" strokeWidth={3} aria-label="to'g'ri javob" />}
            {st === 'wrong' && <X className="h-6 w-6 shrink-0" strokeWidth={3} aria-label="sizning javobingiz, noto'g'ri" />}
          </button>
        );
      })}
    </div>
  );
}

/** Javobdan keyingi izoh qatori (pastdan chiqadi) */
export function FeedbackBar({ tone, text }: { tone: 'correct' | 'wrong' | null; text: string }) {
  const reduce = useReducedMotion();
  if (!tone) return null;
  const ok = tone === 'correct';
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4"
      style={{ backgroundColor: ok ? '#E6F4EC' : '#FCEBEA', borderColor: ok ? '#B7DEC6' : '#F2C3C0' }}
      role="status"
    >
      <div className="mx-auto flex max-w-2xl items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: ok ? '#1E7A46' : '#C8312B' }}>
          {ok ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden="true" /> : <X className="h-6 w-6" strokeWidth={3} aria-hidden="true" />}
        </span>
        <p className="text-lg font-semibold" style={{ color: ok ? '#13512E' : '#8F1F1A' }}>{text}</p>
      </div>
    </motion.div>
  );
}

// ── Natija ─────────────────────────────────────────────────

interface ResultProps {
  gameId: string;
  passed: boolean;
  stars?: number;
  title: string;
  text?: string;
  score?: number;
  scoreLabel?: string;
  primary: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
  children?: ReactNode;
}

export function ResultPanel({ gameId, passed, stars, title, text, score, scoreLabel = 'ball', primary, secondary, children }: ResultProps) {
  const reduce = useReducedMotion();
  const t = gameTheme(gameId);
  return (
    <Panel className="max-w-md p-6 text-center sm:p-8">
      {stars !== undefined && (
        <div className="flex items-end justify-center gap-2" aria-label={`${stars} yulduz`}>
          {[1, 2, 3].map(i => (
            <motion.span key={i} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : i * 0.15, type: 'spring', stiffness: 320, damping: 14 }} className={i === 2 ? '-translate-y-2' : ''}>
              <Star aria-hidden="true" className={`${i === 2 ? 'h-14 w-14' : 'h-11 w-11'} ${i <= stars ? 'fill-[#F5B301] text-[#D99A00]' : 'fill-line text-line'}`} strokeWidth={1.5} />
            </motion.span>
          ))}
        </div>
      )}
      <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight">{title}</h2>
      {text && <p className="mx-auto mt-2 max-w-xs text-base text-muted">{text}</p>}
      {score !== undefined && (
        <p className="mx-auto mt-5 w-fit rounded-2xl px-6 py-3 font-display text-4xl font-semibold tabular-nums" style={{ backgroundColor: t.soft, color: t.color }}>
          {score} <span className="font-sans text-base font-semibold">{scoreLabel}</span>
        </p>
      )}
      {children}
      <div className="mt-6 grid gap-2.5">
        <PressButton color={passed ? t.color : '#C8312B'} lip={passed ? t.lip : '#8F1F1A'} onClick={primary.onClick}>{primary.label}</PressButton>
        {secondary && <PressButton variant="quiet" onClick={secondary.onClick}>{secondary.label}</PressButton>}
      </div>
    </Panel>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center py-20" role="status">
      <span className="h-12 w-12 animate-spin rounded-full border-4 border-ink border-t-transparent" aria-hidden="true" />
      <p className="mt-4 text-base text-muted">{text}</p>
    </div>
  );
}

// ── Rekordlar ──────────────────────────────────────────────

/** O'yin oxiridagi eng yaxshi natijalar (server reytingi) */
export function TopScores({ rows, me }: { rows: { playerName: string; score: number }[]; me?: string }) {
  const my = (me || '').trim().toUpperCase();
  return (
    <Panel className="mt-4 max-w-md p-5">
      <h3 className="font-display text-lg font-semibold">Eng yaxshi natijalar</h3>
      {rows.length === 0 ? <p className="mt-2 text-sm text-muted">Hali natija yo'q. Birinchi bo'ling.</p> : (
        <ol className="mt-3 space-y-1.5">
          {rows.slice(0, 5).map((r, i) => (
            <li key={`${r.playerName}-${i}`} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${r.playerName === my ? 'bg-ink-soft' : ''}`}>
              <span className="w-5 text-right font-display font-semibold" style={{ color: ['#D99A00', '#8D97A8', '#B4501E'][i] || '#5B6472' }}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.playerName}</span>
              <span className="text-sm font-semibold tabular-nums">{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
