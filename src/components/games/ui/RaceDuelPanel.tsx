import { motion } from 'framer-motion';
import { Swords, Loader2, Trophy, WifiOff } from 'lucide-react';

interface LiveProps { me: string; myScore: number; opp: string; oppScore: number; oppDone: boolean; oppOnline: boolean }

/** O'yin davomida: ikki o'yinchining jonli ballari */
export function DuelLiveBar({ me, myScore, opp, oppScore, oppDone, oppOnline }: LiveProps) {
  const total = Math.max(1, myScore + oppScore);
  const myPct = myScore + oppScore === 0 ? 50 : (myScore / total) * 100;
  return (
    <div className="mb-3 w-full rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3" aria-live="polite">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
        <span className="truncate text-indigo-700">{me}: <span className="tabular-nums">{myScore}</span></span>
        <Swords className="mx-2 h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
        <span className="flex items-center gap-1 truncate text-rose-700">
          {!oppOnline && <WifiOff className="h-3.5 w-3.5" aria-label="Aloqa uzilgan" />}
          {opp}: <span className="tabular-nums">{oppScore}</span>{oppDone && <span className="font-normal text-rose-500"> (tugatdi)</span>}
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-rose-400">
        <motion.div className="h-full bg-indigo-600" animate={{ width: `${myPct}%` }} transition={{ type: 'spring', stiffness: 200, damping: 30 }} />
      </div>
    </div>
  );
}

interface ResultProps {
  me: string; myScore: number; opp: string; oppScore: number; oppDone: boolean;
  rematch: 'me' | 'opp' | null; canRematch: boolean; onRematch: () => void; onExit: () => void;
}

/** O'yin oxirida: bellashuv natijasi va revansh */
export function DuelResult({ me, myScore, opp, oppScore, oppDone, rematch, canRematch, onRematch, onExit }: ResultProps) {
  const verdict = !oppDone ? null : myScore > oppScore ? 'win' : myScore < oppScore ? 'lose' : 'draw';
  return (
    <div className="w-full rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xl shadow-zinc-900/5">
      <div className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-md ${verdict === 'win' ? 'bg-gradient-to-br from-amber-400 to-orange-500' : verdict === 'lose' ? 'bg-gradient-to-br from-slate-400 to-slate-600' : 'bg-gradient-to-br from-indigo-500 to-violet-600'}`}>
        {verdict === 'win' ? <Trophy className="h-8 w-8" /> : <Swords className="h-8 w-8" />}
      </div>
      <h2 className="text-2xl font-bold tracking-tight text-zinc-900" role="status">
        {verdict === 'win' ? "G'alaba!" : verdict === 'lose' ? `${opp} yutdi` : verdict === 'draw' ? 'Durang!' : 'Siz tugatdingiz'}
      </h2>
      {!verdict && (
        <p className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> {opp} hali o'ynamoqda…
        </p>
      )}
      <div className="my-6 grid grid-cols-2 gap-3">
        <div className={`rounded-2xl border p-4 ${verdict === 'win' ? 'border-amber-300 bg-amber-50' : 'border-indigo-100 bg-indigo-50/50'}`}>
          <p className="truncate text-xs font-semibold text-zinc-500">{me}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-indigo-600">{myScore}</p>
        </div>
        <div className={`rounded-2xl border p-4 ${verdict === 'lose' ? 'border-amber-300 bg-amber-50' : 'border-rose-100 bg-rose-50/50'}`}>
          <p className="truncate text-xs font-semibold text-zinc-500">{opp}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-rose-600">{oppScore}</p>
        </div>
      </div>
      {rematch === 'opp' && <p className="mb-3 text-xs font-medium text-indigo-600">{opp} yana bellashishni taklif qilmoqda.</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button onClick={onRematch} disabled={!canRematch || rematch === 'me' || !oppDone}
          className="flex-1 rounded-xl bg-indigo-600 py-3.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-indigo-700 disabled:opacity-50 cursor-pointer">
          {rematch === 'me' ? 'Javob kutilmoqda…' : rematch === 'opp' ? 'Qabul qilish' : 'Revansh'}
        </button>
        <button onClick={onExit} className="flex-1 rounded-xl border border-zinc-200/80 bg-white py-3.5 text-xs font-bold uppercase tracking-wider text-zinc-800 transition hover:bg-zinc-50 cursor-pointer">
          Chiqish
        </button>
      </div>
    </div>
  );
}
