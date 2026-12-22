import { motion, useReducedMotion } from 'framer-motion';
import { Loader2, Crown, WifiOff } from 'lucide-react';
import { Panel } from '../kit/GameKit';
import { PressButton } from '../journey/PressButton';
import type { CloseCode } from '../../../lib/gameRoom';

const ME = { color: '#1F3A93', lip: '#14275F', soft: '#E8EDFA' };
const OPP = { color: '#B4501E', lip: '#7A3312', soft: '#FBEDE4' };

interface LiveProps { me: string; myScore: number; opp: string; oppScore: number; oppDone: boolean; oppOnline: boolean }

/** O'yin davomida: ikki o'yinchining jonli ballari (arqon tortish chizig'i) */
export function DuelLiveBar({ me, myScore, opp, oppScore, oppDone, oppOnline }: LiveProps) {
  const total = myScore + oppScore;
  const myPct = total === 0 ? 50 : (myScore / total) * 100;
  return (
    <div className="w-full rounded-[20px] border-2 border-line bg-white p-3" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm font-semibold">
        <span className="min-w-0 truncate" style={{ color: ME.color }}>{me} <span className="font-display text-lg tabular-nums">{myScore}</span></span>
        <span className="flex min-w-0 items-center gap-1 truncate" style={{ color: OPP.color }}>
          {!oppOnline && <WifiOff className="h-4 w-4 shrink-0" aria-label="Raqib aloqasi uzilgan" />}
          {oppDone && <span className="font-normal text-muted">tugatdi,</span>}
          {opp} <span className="font-display text-lg tabular-nums">{oppScore}</span>
        </span>
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full" style={{ backgroundColor: OPP.color }} aria-hidden="true">
        <motion.div className="h-full" style={{ backgroundColor: ME.color }} animate={{ width: `${myPct}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
      </div>
    </div>
  );
}

interface ResultProps {
  me: string; myScore: number; opp: string; oppScore: number; oppDone: boolean; oppOnline: boolean;
  closed: CloseCode | null; rematch: 'me' | 'opp' | null; onRematch: () => void; onExit: () => void;
}

/** O'yin oxirida: bellashuv natijasi va revansh */
export function DuelResult({ me, myScore, opp, oppScore, oppDone, oppOnline, closed, rematch, onRematch, onExit }: ResultProps) {
  const reduce = useReducedMotion();
  // Raqib tugatmasdan chiqib ketsa — g'alaba; aloqa boshqa sabab bilan uzilsa — g'olib aniqlanmaydi
  const verdict = !oppDone ? (closed === 'left' ? 'win' : null) : myScore > oppScore ? 'win' : myScore < oppScore ? 'lose' : 'draw';
  const card = (name: string, score: number, c: typeof ME, won: boolean, label: string) => (
    <motion.div
      initial={reduce ? false : { y: 12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="relative flex flex-col items-center rounded-[20px] border-2 p-4"
      style={{ borderColor: won ? '#F5B301' : '#D5DCE6', backgroundColor: won ? '#FFF8E1' : '#fff' }}
    >
      {won && <Crown className="absolute -top-4 h-7 w-7 fill-[#F5B301] text-[#D99A00]" aria-label="g'olib" />}
      <span className="flex h-12 w-12 items-center justify-center rounded-full font-display text-xl font-semibold text-white" style={{ backgroundColor: c.color, boxShadow: `0 3px 0 ${c.lip}` }}>{name.trim().charAt(0).toUpperCase() || '?'}</span>
      <p className="mt-2 w-full truncate text-center text-sm font-semibold">{name}</p>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-4xl font-semibold tabular-nums" style={{ color: c.color }}>{score}</p>
    </motion.div>
  );

  return (
    <Panel className="p-6 text-center sm:p-8">
      <h2 className="font-display text-3xl font-semibold tracking-tight" role="status">
        {!verdict && closed ? "O'yin uzilib qoldi" : verdict === 'win' ? 'Siz yutdingiz' : verdict === 'lose' ? `${opp} yutdi` : verdict === 'draw' ? 'Durang' : 'Siz tugatdingiz'}
      </h2>
      {closed && !oppDone && <p className="mt-2 text-base text-muted">{closed === 'left' ? `${opp} o'yinni oxiriga yetkazmadi.` : "Xona yopilgani uchun g'olib aniqlanmadi."}</p>}
      {!verdict && !closed && (
        <p className="mt-2 flex items-center justify-center gap-2 text-base text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{opp} hali o'ynayapti
        </p>
      )}
      <div className="mt-7 grid grid-cols-2 gap-3">
        {card(me, myScore, ME, verdict === 'win', 'Siz')}
        {card(opp, oppScore, OPP, verdict === 'lose', 'Raqib')}
      </div>
      {rematch === 'opp' && <p className="mt-4 rounded-xl bg-ink-soft px-3 py-2 text-sm font-semibold text-ink">{opp} yana bellashishni taklif qilyapti.</p>}
      <div className="mt-6 grid gap-2.5">
        <PressButton onClick={onRematch} disabled={Boolean(closed) || !oppOnline || rematch === 'me' || !oppDone}>
          {closed ? `${opp} chiqib ketgan` : !oppOnline ? `${opp} aloqasi uzilgan` : rematch === 'me' ? 'Javob kutilmoqda' : rematch === 'opp' ? 'Taklifni qabul qilish' : 'Yana bellashish'}
        </PressButton>
        <PressButton variant="quiet" onClick={onExit}>Chiqish</PressButton>
      </div>
    </Panel>
  );
}
