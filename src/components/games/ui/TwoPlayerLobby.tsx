import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, Loader2, Check, Share2 } from 'lucide-react';
import QRCode from 'qrcode';
import { inviteUrl, ROOM_ROUTES, type GameRoom, type RoomGameId } from '../../../lib/gameRoom';
import { Panel } from '../kit/GameKit';
import { PressButton } from '../journey/PressButton';
import { gameMeta } from './gameCatalog';

interface Props {
  gameId: RoomGameId;
  room: GameRoom;
  playerName: string;
  onNameChange: (v: string) => void;
  onCreate: () => void;
  onJoin: (pin: string) => void;
  onBack: () => void;
  /** Havoladan kelgan kod: faqat ism va «Qo'shilish» ko'rsatiladi */
  invitedPin?: string;
  /** Masalan: "Oq donalar xona ochganniki" */
  note?: string;
}

const input = 'h-13 w-full rounded-2xl border-2 border-line bg-paper px-4 text-base font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:border-ink focus:bg-white';

/** 2 kishilik o'yin uchun umumiy lobby: xona ochib do'stni havola, QR yoki kod bilan chaqirish, yoki kod bilan qo'shilish */
export default function TwoPlayerLobby({ gameId, room, playerName, onNameChange, onCreate, onJoin, onBack, invitedPin, note }: Props) {
  const navigate = useNavigate();
  const [pin, setPin] = useState(invitedPin || '');
  const [invited, setInvited] = useState(Boolean(invitedPin));
  const [slow, setSlow] = useState(false);
  const busy = room.status === 'connecting';
  const waiting = (room.status === 'waiting' || room.status === 'starting') && room.state;
  const named = playerName.trim().length > 0;

  // Bepul server uxlab qolgan bo'lishi mumkin: sababini aytamiz
  useEffect(() => {
    setSlow(false);
    if (!busy) return;
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [busy]);

  const nameField = (
    <label className="mt-5 block">
      <span className="mb-1.5 block text-sm font-semibold">Ismingiz</span>
      <input value={playerName} onChange={e => onNameChange(e.target.value)} maxLength={30} placeholder="Ali Valiyev" autoComplete="name" className={input} />
    </label>
  );

  return (
    <section className="w-full max-w-md">
      <button type="button" onClick={onBack}
        className="mb-3 flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-muted hover:bg-white hover:text-graphite focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />{waiting ? 'Xonani yopish' : "Yakka o'yinga qaytish"}
      </button>

      {waiting ? (
        room.seat === 0 ? <HostWaiting gameId={gameId} pin={waiting.pin} note={note} /> : (
          <Panel className="p-6 text-center sm:p-8">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Xonaga kirdingiz</h2>
            <p className="mt-2 flex items-center justify-center gap-2 text-base text-muted" role="status">
              <Loader2 className="h-5 w-5 animate-spin text-ink" aria-hidden="true" />{room.opponent?.name || 'Raqib'} qaytishi bilan o'yin boshlanadi
            </p>
          </Panel>
        )
      ) : invited ? (
        <Panel className="p-5 sm:p-6">
          <form onSubmit={e => { e.preventDefault(); if (named) onJoin(pin); }}>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Do'stingiz sizni chaqirdi</h2>
            <p className="mt-1 text-base text-muted">{gameMeta(gameId)?.title}, {pin}-xona. Ismingizni yozib qo'shiling.</p>
            {nameField}
            <PressButton type="submit" className="mt-4" disabled={busy || !named}>
              {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}Qo'shilish
            </PressButton>
          </form>
          <button type="button" onClick={() => setInvited(false)} className="mt-3 h-10 w-full rounded-xl text-sm font-semibold text-muted hover:text-graphite focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">Boshqa kod yoki yangi xona</button>
        </Panel>
      ) : (
        <div className="space-y-4">
          <Panel className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Do'st bilan bellashuv</h2>
            <p className="mt-1 text-base text-muted">Xona oching va do'stingizga havola, QR yoki kod yuboring.</p>
            {nameField}
            <PressButton className="mt-4" onClick={onCreate} disabled={busy || !named}>
              {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}Xona ochish
            </PressButton>
            {note && <p className="mt-3 text-sm text-muted">{note}</p>}
          </Panel>

          <Panel className="p-5 sm:p-6">
            <form onSubmit={e => { e.preventDefault(); if (pin.length >= 4 && named) onJoin(pin); }}>
              <h2 className="font-display text-xl font-semibold">Kod bilan qo'shilish</h2>
              <label className="mt-3 block">
                <span className="sr-only">Xona kodi</span>
                <input value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="0000"
                  className="h-16 w-full rounded-2xl border-2 border-line bg-paper text-center font-display text-3xl font-semibold tracking-[0.4em] outline-none transition-colors placeholder:text-line focus:border-ink focus:bg-white" />
              </label>
              <PressButton type="submit" className="mt-4" variant="quiet" disabled={busy || pin.length < 4 || !named}>Qo'shilish</PressButton>
              {!named && <p className="mt-2 text-sm text-muted">Avval yuqorida ismingizni yozing.</p>}
            </form>
          </Panel>
        </div>
      )}

      {busy && slow && <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm text-muted" role="status">Server uyg'onyapti, bu bir daqiqagacha cho'zilishi mumkin. Sahifani yopmang.</p>}
      {room.error && !busy && (
        <div className="mt-4 rounded-2xl border-2 border-pen/25 bg-pen-soft px-4 py-3 text-sm font-semibold text-pen" role="alert">
          {room.error}
          {room.otherGame && (
            <button type="button" onClick={() => navigate(`${ROOM_ROUTES[room.otherGame!]}?room=${pin}`)} className="mt-1 block underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
              {gameMeta(room.otherGame)?.title} o'yiniga o'tish
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function HostWaiting({ gameId, pin, note }: { gameId: RoomGameId; pin: string; note?: string }) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState('');
  const url = inviteUrl(gameId, pin);
  const canShare = typeof navigator.share === 'function';

  useEffect(() => { QRCode.toDataURL(url, { width: 480, margin: 1, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr('')); }, [url]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ruxsat yo'q: kod baribir ekranda */ }
  };
  const share = () => { navigator.share({ title: gameMeta(gameId)?.title, text: `Men bilan o'yna! Xona kodi: ${pin}`, url }).catch(() => { /* bekor qilindi */ }); };

  return (
    <Panel className="p-6 text-center sm:p-8">
      <h2 className="font-display text-2xl font-semibold tracking-tight">Do'stingizni chaqiring</h2>
      <p className="mt-1 text-base text-muted">Havolani yuboring yoki QR kodni skanerlatsin. Kodni «O'yinlar» sahifasida ham kiritish mumkin.</p>
      <div className="mt-5 flex justify-center gap-2" role="img" aria-label={`Xona kodi ${pin.split('').join(' ')}`}>
        {pin.split('').map((d, i) => (
          <span key={i} aria-hidden="true" className="flex h-16 w-12 items-center justify-center rounded-2xl border-2 border-line bg-paper font-display text-4xl font-semibold text-ink" style={{ boxShadow: '0 4px 0 #D5DCE6' }}>{d}</span>
        ))}
      </div>
      {qr && <img src={qr} alt="Xonaga kirish QR kodi" className="mx-auto mt-5 h-40 w-40 rounded-2xl border-2 border-line" />}
      <div className="mt-5 grid gap-2.5">
        {canShare && <PressButton onClick={share}><Share2 className="h-5 w-5" aria-hidden="true" />Havolani yuborish</PressButton>}
        <PressButton variant={canShare ? 'quiet' : 'solid'} onClick={() => void copy()}>
          {copied ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}{copied ? 'Nusxalandi' : 'Havolani nusxalash'}
        </PressButton>
      </div>
      <p className="mt-6 flex items-center justify-center gap-2 text-base font-semibold" role="status">
        <Loader2 className="h-5 w-5 animate-spin text-ink" aria-hidden="true" />Raqib kutilmoqda
      </p>
      {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    </Panel>
  );
}
