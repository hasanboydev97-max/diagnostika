import { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Plus, LogIn, ArrowLeft, Copy, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { RoomState } from '../../../lib/gameRoom';

interface Props {
  status: 'idle' | 'connecting' | 'waiting' | 'playing' | 'closed';
  state: RoomState | null;
  error: string | null;
  playerName: string;
  onNameChange: (v: string) => void;
  onCreate: () => void;
  onJoin: (pin: string) => void;
  onBack: () => void;
  /** Masalan: "Oq donalar xona ochganniki" */
  note?: string;
}

/** 2 kishilik o'yin uchun umumiy lobby: xona ochish (PIN olish) yoki PIN bilan qo'shilish */
export default function TwoPlayerLobby({ status, state, error, playerName, onNameChange, onCreate, onJoin, onBack, note }: Props) {
  const [pin, setPin] = useState('');
  const waiting = status === 'waiting' && state;
  const busy = status === 'connecting';

  const copyPin = async () => {
    if (!state) return;
    try { await navigator.clipboard.writeText(state.pin); toast.success('PIN nusxalandi'); } catch { /* ruxsat yo'q */ }
  };

  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
      className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.35)] backdrop-blur-xl md:p-8">
      <button onClick={onBack} className="mb-4 flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
        <ArrowLeft className="h-4 w-4" /> Orqaga
      </button>

      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md">
          <Users className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">Do'st bilan onlayn</h2>
        <p className="mt-1 text-xs text-slate-500">Biringiz xona ochadi, ikkinchingiz PIN kod bilan qo'shiladi.</p>
      </div>

      {waiting ? (
        <div className="text-center" role="status" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Xona PIN kodi</p>
          <button onClick={copyPin} className="mx-auto mt-2 flex items-center gap-3 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50 px-6 py-3 cursor-pointer" aria-label={`PIN ${state.pin}, nusxalash`}>
            <span className="font-mono text-4xl font-bold tracking-[0.3em] text-indigo-700">{state.pin}</span>
            <Copy className="h-5 w-5 text-indigo-400" />
          </button>
          <p className="mt-5 flex items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" /> Raqib kutilmoqda…
          </p>
          <p className="mt-2 text-xs text-slate-400">Do'stingiz shu o'yinda "Do'st bilan" bo'limiga kirib, shu kodni kiritsin.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">Ismingiz</span>
            <input value={playerName} onChange={e => onNameChange(e.target.value)} maxLength={30} placeholder="Ism"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100" />
          </label>

          <button onClick={onCreate} disabled={busy || !playerName.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-40 cursor-pointer">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Xona ochish
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" /> yoki <span className="h-px flex-1 bg-slate-200" /></div>

          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (pin.trim() && playerName.trim()) onJoin(pin); }}>
            <input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="PIN kod" aria-label="PIN kod"
              className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-center font-mono text-lg font-semibold tracking-[0.25em] outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100" />
            <button type="submit" disabled={busy || pin.length < 4 || !playerName.trim()}
              className="flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-40 cursor-pointer">
              <LogIn className="h-4 w-4" /> Qo'shilish
            </button>
          </form>
          {note && <p className="text-center text-xs text-slate-400">{note}</p>}
        </div>
      )}

      {error && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700" role="alert">{error}</p>}
    </motion.section>
  );
}
