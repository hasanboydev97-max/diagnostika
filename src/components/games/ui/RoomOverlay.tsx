import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import type { GameRoom } from '../../../lib/gameRoom';
import { gameSound } from '../../../utils/gameSound';

/** O'yin ustidagi umumiy qatlam: 3-2-1 sanoq va aloqa uzilgani haqida xabar */
/** inGame — o'yin maydoni ko'rinib turibdi (natija ekranida uzilish xabari ko'rsatilmaydi) */
export default function RoomOverlay({ room, myName, inGame = true }: { room: GameRoom; myName: string; inGame?: boolean }) {
  const reduce = useReducedMotion();
  const counting = room.status === 'starting' && room.countdown > 0;
  useEffect(() => { if (counting) gameSound.playTick(room.countdown === 1); }, [counting, room.countdown]);

  if (counting) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink px-6 text-center text-white" role="status" aria-label={`O'yin ${room.countdown} soniyadan keyin boshlanadi`}>
        <p className="max-w-full truncate font-display text-2xl font-semibold sm:text-3xl">{myName}</p>
        <p className="my-1 text-base text-white/75">va</p>
        <p className="max-w-full truncate font-display text-2xl font-semibold sm:text-3xl">{room.opponent?.name}</p>
        <motion.p key={room.countdown} initial={reduce ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25 }}
          className="mt-8 font-display text-[9rem] font-semibold leading-none tabular-nums">{room.countdown}</motion.p>
      </div>
    );
  }
  if (room.status !== 'playing' || !inGame) return null;
  const text = !room.connected ? 'Aloqa uzildi, qayta ulanyapmiz. Yurishlaringiz va ballaringiz saqlanadi.'
    : room.opponent?.online === false ? `${room.opponent.name} aloqasi uzildi. 90 soniyagacha kutamiz.` : null;
  if (!text) return null;
  return (
    <div className="fixed inset-x-0 top-[4.5rem] z-40 flex justify-center px-4" role="status">
      <p className="flex items-center gap-2 rounded-2xl bg-graphite px-4 py-2.5 text-sm font-semibold text-white"><WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />{text}</p>
    </div>
  );
}
