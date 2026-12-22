import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { peekRoom, ROOM_ROUTES } from '../../../lib/gameRoom';

/** Portalda: do'st bergan kodni kiritish — qaysi o'yin ekanini bilish shart emas */
export default function JoinByCode() {
  const navigate = useNavigate();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4 || busy) return;
    setBusy(true); setError('');
    try {
      const { gameId } = await peekRoom(pin);
      navigate(`${ROOM_ROUTES[gameId]}?room=${pin}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={go} className="rounded-[22px] border-2 border-line bg-white p-4">
      <label htmlFor="room-code" className="block text-base font-semibold">Do'stingiz kod berdimi?</label>
      <div className="mt-2 flex gap-2">
        <input id="room-code" value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }} inputMode="numeric" autoComplete="off" placeholder="0000"
          className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-line bg-paper px-4 text-center font-display text-xl font-semibold tracking-[0.3em] outline-none placeholder:text-line focus:border-ink focus:bg-white" />
        <button type="submit" disabled={pin.length < 4 || busy}
          className="flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-ink px-5 text-base font-semibold text-white hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Kirish
        </button>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-pen" role="alert">{error}</p>}
    </form>
  );
}
