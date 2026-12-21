import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/**
 * 2 kishilik o'yin xonasi (server: server/sockets/gameRooms.js).
 * Bir o'yinchi xona ochadi va PIN oladi, ikkinchisi PIN bilan qo'shiladi.
 */

const SOCKET_URL = import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace('/api', '') : 'http://localhost:5000';

export type RoomGameId = 'shashka' | 'english-words' | 'russian-words';

export interface RoomState {
  pin: string;
  gameId: RoomGameId;
  players: ({ name: string; online: boolean } | null)[];
  seed: number;
  round: number;
  turn: number;
  started: boolean;
}

export interface RoomHandlers<M> {
  /** Ikkinchi o'yinchi qo'shildi yoki revansh boshlandi — yangi raund */
  onStart?: (s: RoomState) => void;
  onMove?: (move: M, seat: number) => void;
  onProgress?: (p: { seat: number; score: number; done: boolean }) => void;
  onEvent?: (e: { seat: number; type: 'resign' | 'draw_offer' | 'draw_accept' }) => void;
  onRematchRequest?: () => void;
  onClosed?: (reason: string) => void;
}

type Status = 'idle' | 'connecting' | 'waiting' | 'playing' | 'closed';

export function useGameRoom<M = unknown>(gameId: RoomGameId, handlers: RoomHandlers<M>) {
  const [status, setStatus] = useState<Status>('idle');
  const [state, setState] = useState<RoomState | null>(null);
  const [seat, setSeat] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const pinRef = useRef<string | null>(null);
  const nameRef = useRef('');
  const h = useRef(handlers);
  h.current = handlers;

  const disconnect = useCallback(() => {
    const s = socketRef.current;
    if (s) {
      if (pinRef.current) s.emit('gr_leave', { pin: pinRef.current });
      s.removeAllListeners();
      s.disconnect();
    }
    socketRef.current = null;
    pinRef.current = null;
  }, []);

  useEffect(() => disconnect, [disconnect]);

  const connect = useCallback(() => {
    disconnect();
    const s = io(SOCKET_URL, { transports: ['websocket', 'polling'], reconnectionAttempts: 8 });
    socketRef.current = s;
    s.on('gr_start', (st: RoomState) => { setState(st); setStatus('playing'); h.current.onStart?.(st); });
    s.on('gr_state', (st: RoomState) => setState(st));
    s.on('gr_move', ({ move, seat: from, turn }: { move: M; seat: number; turn: number }) => {
      setState(prev => (prev ? { ...prev, turn } : prev));
      h.current.onMove?.(move, from);
    });
    s.on('gr_progress', (p: { seat: number; score: number; done: boolean }) => h.current.onProgress?.(p));
    s.on('gr_event', (e: { seat: number; type: 'resign' | 'draw_offer' | 'draw_accept' }) => h.current.onEvent?.(e));
    s.on('gr_rematch_request', () => h.current.onRematchRequest?.());
    s.on('gr_closed', ({ reason }: { reason: string }) => {
      pinRef.current = null;
      setStatus('closed');
      setError(reason);
      h.current.onClosed?.(reason);
    });
    s.on('connect_error', () => setError("Serverga ulanib bo'lmadi. Internetni tekshiring."));
    // Aloqa qayta tiklansa — o'z joyimizga qaytamiz
    s.io.on('reconnect', () => {
      if (pinRef.current) s.emit('gr_join', { pin: pinRef.current, gameId, name: nameRef.current }, () => {});
    });
    return s;
  }, [disconnect, gameId]);

  const create = useCallback((name: string) => {
    setError(null);
    setStatus('connecting');
    nameRef.current = name;
    const s = connect();
    s.emit('gr_create', { gameId, name }, (res: { ok: boolean; error?: string; seat: number; state: RoomState }) => {
      if (!res?.ok) { setError(res?.error || 'Xatolik'); setStatus('idle'); return; }
      pinRef.current = res.state.pin;
      setSeat(res.seat);
      setState(res.state);
      setStatus('waiting');
    });
  }, [connect, gameId]);

  const join = useCallback((pin: string, name: string) => {
    setError(null);
    setStatus('connecting');
    nameRef.current = name;
    const s = connect();
    s.emit('gr_join', { pin: pin.trim(), gameId, name }, (res: { ok: boolean; error?: string; seat: number; state: RoomState }) => {
      if (!res?.ok) { setError(res?.error || 'Xatolik'); setStatus('idle'); disconnect(); return; }
      pinRef.current = res.state.pin;
      setSeat(res.seat);
      setState(res.state);
      if (res.state.started) setStatus('playing');
    });
  }, [connect, disconnect, gameId]);

  const leave = useCallback(() => {
    disconnect();
    setStatus('idle');
    setState(null);
    setError(null);
  }, [disconnect]);

  const emit = (event: string, data: object = {}) => {
    if (pinRef.current) socketRef.current?.emit(event, { pin: pinRef.current, ...data });
  };

  return {
    status, state, seat, error,
    opponent: state?.players[1 - seat] ?? null,
    me: state?.players[seat] ?? null,
    create, join, leave,
    sendMove: (move: M) => {
      emit('gr_move', { move });
      setState(prev => (prev ? { ...prev, turn: 1 - prev.turn } : prev));
    },
    sendProgress: (score: number, done = false) => emit('gr_progress', { score, done }),
    sendEvent: (type: 'resign' | 'draw_offer' | 'draw_accept') => emit('gr_event', { type }),
    requestRematch: () => emit('gr_rematch'),
  };
}

/** Seed'li tasodifiy son generatori (mulberry32): ikkala o'yinchida bir xil savollar ketma-ketligi uchun */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Poyga bellashuvi (so'z o'yinlari): ikkala o'yinchi bir xil seed bilan bir xil savollarni oladi,
 * ballar jonli almashiladi. `onStart` ga seed'li generator beriladi — o'yin shu bilan boshlanadi.
 */
export function useRaceDuel(gameId: RoomGameId, onStart: (rng: () => number) => void) {
  const [oppScore, setOppScore] = useState(0);
  const [oppDone, setOppDone] = useState(false);
  const [active, setActive] = useState(false);
  const [rematch, setRematch] = useState<'me' | 'opp' | null>(null);
  const startRef = useRef(onStart);
  startRef.current = onStart;

  const room = useGameRoom(gameId, {
    onStart: st => {
      setOppScore(0);
      setOppDone(false);
      setRematch(null);
      setActive(true);
      startRef.current(seededRandom(st.seed));
    },
    onProgress: p => { setOppScore(p.score); if (p.done) setOppDone(true); },
    onRematchRequest: () => setRematch('opp'),
  });

  return {
    room,
    active,
    oppScore,
    oppDone,
    rematch,
    opponentName: room.opponent?.name || 'Raqib',
    opponentOnline: room.opponent?.online !== false,
    askRematch: () => { setRematch(r => (r === 'opp' ? r : 'me')); room.requestRematch(); },
    exit: () => { room.leave(); setActive(false); setRematch(null); },
  };
}
