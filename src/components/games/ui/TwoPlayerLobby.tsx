import { useState } from 'react';
import { ArrowLeft, Copy, Loader2, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { RoomState } from '../../../lib/gameRoom';
import { Panel } from '../kit/GameKit';
import { PressButton } from '../journey/PressButton';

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

const input = 'h-13 w-full rounded-2xl border-2 border-line bg-paper px-4 text-base font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:border-ink focus:bg-white';

/** 2 kishilik o'yin uchun umumiy lobby: xona ochish (PIN olish) yoki PIN bilan qo'shilish */
export default function TwoPlayerLobby({ status, state, error, playerName, onNameChange, onCreate, onJoin, onBack, note }: Props) {
  const [pin, setPin] = useState('');
  const [copied, setCopied] = useState(false);
  const waiting = status === 'waiting' && state;
  const busy = status === 'connecting';
  const named = playerName.trim().length > 0;

  const copyPin = async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.pin);
      setCopied(true);
      toast.success('PIN nusxalandi');
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ruxsat yo'q */ }
  };

  return (
    <section className="w-full max-w-md">
      <button type="button" onClick={onBack}
        className="mb-3 flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-muted hover:bg-white hover:text-graphite focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />Yakka o'yinga qaytish
      </button>

      {waiting ? (
        <Panel className="p-6 text-center sm:p-8">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Xona tayyor</h2>
          <p className="mt-1 text-base text-muted">Do'stingiz shu o'yinda «Do'st bilan bellashuv»ni bosib, quyidagi kodni kiritsin.</p>
          <div className="mt-6 flex justify-center gap-2" aria-label={`PIN kod ${state.pin.split('').join(' ')}`}>
            {state.pin.split('').map((d, i) => (
              <span key={i} aria-hidden="true" className="flex h-16 w-12 items-center justify-center rounded-2xl border-2 border-line bg-paper font-display text-4xl font-semibold text-ink" style={{ boxShadow: '0 4px 0 #D5DCE6' }}>{d}</span>
            ))}
          </div>
          <PressButton className="mx-auto mt-5 max-w-56" size="md" variant="quiet" onClick={copyPin}>
            {copied ? <Check className="h-4 w-4 text-tick" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copied ? 'Nusxalandi' : 'Kodni nusxalash'}
          </PressButton>
          <p className="mt-6 flex items-center justify-center gap-2 text-base font-semibold text-graphite" role="status" aria-live="polite">
            <Loader2 className="h-5 w-5 animate-spin text-ink" aria-hidden="true" />Raqib kutilmoqda
          </p>
          {note && <p className="mt-2 text-sm text-muted">{note}</p>}
        </Panel>
      ) : (
        <div className="space-y-4">
          <Panel className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Do'st bilan bellashuv</h2>
            <p className="mt-1 text-base text-muted">Biringiz xona ochadi, ikkinchingiz uning kodi bilan qo'shiladi.</p>
            <label className="mt-5 block">
              <span className="mb-1.5 block text-sm font-semibold">Ismingiz</span>
              <input value={playerName} onChange={e => onNameChange(e.target.value)} maxLength={30} placeholder="Ali Valiyev" autoComplete="name" className={input} />
            </label>
            <PressButton className="mt-4" onClick={onCreate} disabled={busy || !named}>
              {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}Xona ochish
            </PressButton>
            {note && <p className="mt-3 text-sm text-muted">{note}</p>}
          </Panel>

          <Panel className="p-5 sm:p-6">
            <form onSubmit={e => { e.preventDefault(); if (pin.length >= 4 && named) onJoin(pin); }}>
              <h2 className="font-display text-xl font-semibold">Kod bilan qo'shilish</h2>
              <label className="mt-3 block">
                <span className="sr-only">PIN kod</span>
                <input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000"
                  className="h-16 w-full rounded-2xl border-2 border-line bg-paper text-center font-display text-3xl font-semibold tracking-[0.4em] outline-none transition-colors placeholder:text-line focus:border-ink focus:bg-white" />
              </label>
              <PressButton type="submit" className="mt-4" variant="quiet" disabled={busy || pin.length < 4 || !named}>Qo'shilish</PressButton>
              {!named && <p className="mt-2 text-sm text-muted">Avval yuqorida ismingizni yozing.</p>}
            </form>
          </Panel>
        </div>
      )}

      {error && <p className="mt-4 rounded-2xl border-2 border-pen/25 bg-pen-soft px-4 py-3 text-sm font-semibold text-pen" role="alert">{error}</p>}
    </section>
  );
}
