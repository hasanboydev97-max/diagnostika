import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/**
 * 2 kishilik o'yin xonasi (server: server/sockets/gameRooms.js).
 * Bir o'yinchi xona ochadi va PIN yoki havola yuboradi, ikkinchisi qo'shiladi, 3-2-1 dan keyin birga boshlashadi.
 * Aloqa uzilsa ulanish o'zi tiklanadi va o'tkazib yuborilgan yurish/ballar tenglashtiriladi.
 */

export const SOCKET_URL = import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace('/api', '') : 'http://localhost:5000';

export type RoomGameId = 'shashka' | 'english-words' | 'russian-words' | 'arqon-tortish';
export const ROOM_ROUTES: Record<RoomGameId, string> = {
  shashka: '/games/shashka',
  'english-words': '/games/english-words',
  'russian-words': '/games/russian-words',
  'arqon-tortish': '/games/arqon-tortish',
};
export const inviteUrl = (gameId: RoomGameId, pin: string) => `${window.location.origin}${ROOM_ROUTES[gameId]}?room=${pin}`;

export interface RoomPlayer { name: string; online: boolean; score: number; done: boolean }
export interface RoomState {
  pin: string;
  gameId: RoomGameId;
  /** Xona egasi tanlagan qiyinlik darajasi (arqon tortish) */
  level?: number;
  players: (RoomPlayer | null)[];
  seed: number;
  round: number;
  turn: number;
  started: boolean;
}
export interface LoggedMove<M> { seat: number; move: M }
export type CloseCode = 'left' | 'idle' | 'replaced' | 'gone';

export interface RoomHandlers<M> {
  /** 3-2-1 tugadi — raund boshlandi (birinchi o'yin yoki revansh) */
  onStart?: (s: RoomState, seat: number, deck: unknown[] | null) => void;
  onMove?: (move: M, seat: number) => void;
  /** Sahifa yangilandi: o'yin tarixi bilan davom ettirish (faqat navbatli o'yinlar) */
  onRestore?: (s: RoomState, seat: number, moves: LoggedMove<M>[]) => void;
  /** Yangilangan sahifada kutish xonasi tiklandi */
  onRestoreWaiting?: () => void;
  onProgress?: (p: { seat: number; score: number; done: boolean }) => void;
  onRoundOver?: (scores: number[]) => void;
  onEvent?: (e: { seat: number; type: 'resign' | 'draw_offer' | 'draw_accept' }) => void;
  onRematchRequest?: () => void;
  onClosed?: (reason: string, code: CloseCode) => void;
}

export type RoomStatus = 'idle' | 'connecting' | 'waiting' | 'starting' | 'playing' | 'closed';

type Ack = { ok: boolean; error?: string; gameId?: RoomGameId; seat: number; token: string; state: RoomState };
type ResumeAck<M> = Ack & { moves: LoggedMove<M>[]; over: boolean };

/** Bepul server uxlab qolgan bo'lsa uyg'onishi bir daqiqagacha cho'ziladi */
const CONNECT_TIMEOUT_MS = 90_000;
const SESSION_KEY = 'hb_game_room';

interface Session { pin: string; token: string; gameId: RoomGameId }
const readSession = (gameId: RoomGameId): Session | null => {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    return s?.gameId === gameId && s.pin && s.token ? s : null;
  } catch { return null; }
};
const writeSession = (s: Session | null) => {
  try { if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); else sessionStorage.removeItem(SESSION_KEY); } catch { /* yopiq */ }
};

/** Serverdagi va mahalliy yurishlar tarixini solishtirish: nima yetishmayapti, nimani qayta yuborish kerak */
export function reconcileMoves<M>(local: LoggedMove<M>[], server: LoggedMove<M>[], mySeat: number) {
  return {
    missing: server.slice(local.length),
    resend: local.slice(server.length).map((m, i) => ({ ...m, ply: server.length + i })).filter(m => m.seat === mySeat),
  };
}

export function useGameRoom<M = unknown>(gameId: RoomGameId, handlers: RoomHandlers<M>, opts: { restorable?: boolean } = {}) {
  const [status, setStatus] = useState<RoomStatus>('idle');
  const [state, setState] = useState<RoomState | null>(null);
  const [seat, setSeat] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** Kod boshqa o'yinniki bo'lsa — o'sha o'yin */
  const [otherGame, setOtherGame] = useState<RoomGameId | null>(null);
  const [countdown, setCountdown] = useState(0);
  /** O'zimizning aloqamiz (o'yin davomida uzilsa — ogohlantirish) */
  const [connected, setConnected] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const session = useRef<Session | null>(null);
  const seatRef = useRef(0);
  const roundRef = useRef(0);
  const log = useRef<LoggedMove<M>[]>([]);
  const lastProgress = useRef<{ score: number; done: boolean } | null>(null);
  /** Aloqa yo'q paytda bosilgan «taslim bo'lish» — tiklanganda yuboriladi */
  const pendingEvent = useRef<string | null>(null);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const h = useRef(handlers);
  h.current = handlers;

  const stopCountdown = () => { if (ticker.current) clearInterval(ticker.current); ticker.current = null; setCountdown(0); };
  const takeSeat = (n: number) => { seatRef.current = n; setSeat(n); };

  const disconnect = useCallback(() => {
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
    const s = socketRef.current;
    if (s) {
      if (session.current) { s.emit('gr_leave', { pin: session.current.pin }); writeSession(null); }
      s.removeAllListeners();
      s.disconnect();
    }
    socketRef.current = null;
    session.current = null;
  }, []);
  useEffect(() => disconnect, [disconnect]);

  const closeWith = useCallback((reason: string, code: CloseCode) => {
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
    setCountdown(0);
    session.current = null;
    writeSession(null);
    socketRef.current?.removeAllListeners();
    socketRef.current?.disconnect();
    socketRef.current = null;
    setStatus('closed');
    setError(reason);
    h.current.onClosed?.(reason, code);
  }, []);

  /** Aloqa tiklangach: joyimizni qaytarib olamiz va tarixni tenglashtiramiz */
  const resume = useCallback((s: Socket) => {
    const ses = session.current;
    if (!ses) return;
    s.emit('gr_resume', { pin: ses.pin, token: ses.token }, (res: ResumeAck<M>) => {
      if (session.current !== ses) return;
      if (!res?.ok) { closeWith("Aloqa uzilgan paytda xona yopilgan", 'gone'); return; }
      setState(res.state);
      if (res.state.round !== roundRef.current) return; // yangi raund — gr_start o'zi keladi
      const { missing, resend } = reconcileMoves(log.current, res.moves || [], seatRef.current);
      for (const m of missing) { log.current.push(m); h.current.onMove?.(m.move, m.seat); }
      for (const m of resend) s.emit('gr_move', { pin: ses.pin, round: roundRef.current, ply: m.ply, move: m.move });
      if (pendingEvent.current) { s.emit('gr_event', { pin: ses.pin, type: pendingEvent.current }); pendingEvent.current = null; }
      if (lastProgress.current) s.emit('gr_progress', { pin: ses.pin, round: roundRef.current, ...lastProgress.current });
      const opp = res.state.players[1 - seatRef.current];
      if (opp && res.state.started) h.current.onProgress?.({ seat: 1 - seatRef.current, score: opp.score, done: opp.done });
      if (res.over && res.state.players.every(p => p?.done)) h.current.onRoundOver?.(res.state.players.map(p => p!.score));
    });
  }, [closeWith]);

  const connect = useCallback(() => {
    disconnect();
    const s = io(SOCKET_URL, { transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    socketRef.current = s;
    s.on('connect', () => { setConnected(true); resume(s); });
    s.on('disconnect', () => setConnected(false));
    s.on('gr_start', ({ startsIn = 0, deck = null, ...st }: RoomState & { startsIn?: number; deck?: unknown[] | null }) => {
      setState(st);
      roundRef.current = st.round;
      log.current = [];
      lastProgress.current = null;
      pendingEvent.current = null;
      stopCountdown();
      const begin = () => { stopCountdown(); setStatus('playing'); h.current.onStart?.(st, seatRef.current, deck); };
      if (startsIn <= 0) { begin(); return; }
      setStatus('starting');
      const at = Date.now() + startsIn;
      setCountdown(Math.ceil(startsIn / 1000));
      ticker.current = setInterval(() => {
        const left = at - Date.now();
        if (left <= 0) begin(); else setCountdown(Math.ceil(left / 1000));
      }, 100);
    });
    s.on('gr_state', (st: RoomState) => setState(st));
    s.on('gr_move', ({ move, seat: from, turn, ply }: { move: M; seat: number; turn: number; ply: number }) => {
      if (ply !== undefined && ply !== log.current.length) return; // tiklash paytida allaqachon olingan
      log.current.push({ seat: from, move });
      setState(prev => (prev ? { ...prev, turn } : prev));
      h.current.onMove?.(move, from);
    });
    s.on('gr_progress', (p: { seat: number; score: number; done: boolean }) => h.current.onProgress?.(p));
    s.on('gr_round_over', ({ scores }: { scores: number[] }) => h.current.onRoundOver?.(scores));
    s.on('gr_event', (e: { seat: number; type: 'resign' | 'draw_offer' | 'draw_accept' }) => h.current.onEvent?.(e));
    s.on('gr_rematch_request', () => h.current.onRematchRequest?.());
    s.on('gr_closed', ({ reason, code = 'left' }: { reason: string; code?: CloseCode }) => closeWith(reason, code));
    return s;
  }, [disconnect, resume, closeWith]);

  /** Birinchi so'rov: server javob bermasa tugma abadiy aylanib qolmaydi */
  const request = useCallback((event: string, data: object, onOk: (res: Ack) => void) => {
    setError(null);
    setOtherGame(null);
    setStatus('connecting');
    const s = connect();
    s.timeout(CONNECT_TIMEOUT_MS).emit(event, data, (timeout: Error | null, res: Ack) => {
      if (socketRef.current !== s) return;
      if (timeout || !res?.ok) {
        disconnect();
        setError(timeout ? "Serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring." : res?.error || "Ulanib bo'lmadi");
        setOtherGame(res?.gameId ?? null);
        setStatus('idle');
        return;
      }
      session.current = { pin: res.state.pin, token: res.token, gameId };
      writeSession(session.current);
      takeSeat(res.seat);
      setState(res.state);
      onOk(res);
    });
  }, [connect, disconnect, gameId]);

  const create = useCallback((name: string, deck?: unknown[], level?: number) => {
    request('gr_create', { gameId, name, deck, level }, () => setStatus('waiting'));
  }, [request, gameId]);

  const join = useCallback((pin: string, name: string) => {
    request('gr_join', { pin: pin.trim(), gameId, name }, () => setStatus(prev => (prev === 'connecting' ? 'waiting' : prev)));
  }, [request, gameId]);

  const leave = useCallback(() => {
    disconnect();
    setStatus('idle');
    setState(null);
    setError(null);
    setOtherGame(null);
    setCountdown(0);
  }, [disconnect]);

  // Sahifa yangilandi: kutish xonasi yoki shashka partiyasi davom etadi. Poyga vaqti to'xtamagani uchun u tiklanmaydi.
  useEffect(() => {
    const saved = readSession(gameId);
    if (!saved) return;
    const s = connect();
    setStatus('connecting');
    s.timeout(CONNECT_TIMEOUT_MS).emit('gr_resume', { pin: saved.pin, token: saved.token }, (timeout: Error | null, res: ResumeAck<M>) => {
      if (socketRef.current !== s) return;
      if (timeout || !res?.ok) { writeSession(null); disconnect(); setStatus('idle'); return; }
      session.current = saved;
      if (res.state.started && (!opts.restorable || res.over)) { leave(); return; }
      takeSeat(res.seat);
      setState(res.state);
      if (!res.state.started) {
        setStatus(prev => (prev === 'connecting' ? 'waiting' : prev));
        h.current.onRestoreWaiting?.();
        return;
      }
      roundRef.current = res.state.round;
      log.current = [...res.moves];
      setStatus('playing');
      h.current.onRestore?.(res.state, res.seat, res.moves);
    });
    return () => { if (!session.current) disconnect(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Uzilgan paytda yuborilganlar yo'qolmaydi: resume() ularni qayta yuboradi */
  const emit = (event: string, data: object = {}) => {
    const s = socketRef.current;
    if (session.current && s?.connected) s.emit(event, { pin: session.current.pin, round: roundRef.current, ...data });
  };

  return {
    status, state, seat, error, otherGame, countdown, connected,
    opponent: state?.players[1 - seat] ?? null,
    me: state?.players[seat] ?? null,
    create, join, leave,
    sendMove: (move: M) => {
      const ply = log.current.length;
      log.current.push({ seat: seatRef.current, move });
      emit('gr_move', { move, ply });
      setState(prev => (prev ? { ...prev, turn: 1 - prev.turn } : prev));
    },
    sendProgress: (score: number, done = false) => {
      if (lastProgress.current?.done) return;
      lastProgress.current = { score, done };
      emit('gr_progress', { score, done });
    },
    sendEvent: (type: 'resign' | 'draw_offer' | 'draw_accept') => {
      if (socketRef.current?.connected) emit('gr_event', { type }); else pendingEvent.current = type;
    },
    requestRematch: () => emit('gr_rematch'),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GameRoom<M = any> = ReturnType<typeof useGameRoom<M>>;

/** Kod qaysi o'yinga tegishli ekanini bilish (portaldagi «kodni kiriting» maydoni) */
export function peekRoom(pin: string): Promise<{ gameId: RoomGameId; host: string }> {
  return new Promise((resolve, reject) => {
    const s = io(SOCKET_URL, { transports: ['websocket', 'polling'], forceNew: true });
    s.timeout(CONNECT_TIMEOUT_MS).emit('gr_peek', { pin }, (timeout: Error | null, res: { ok: boolean; error?: string; gameId: RoomGameId; host: string; full: boolean }) => {
      s.disconnect();
      if (timeout) reject(new Error("Serverga ulanib bo'lmadi. Internetni tekshiring."));
      else if (!res?.ok) reject(new Error(res?.error || 'Xona topilmadi'));
      else if (res.full) reject(new Error("Bu xona to'lgan. Do'stingiz yangi xona ochsin."));
      else resolve(res);
    });
  });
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
 * Poyga bellashuvi (so'z o'yinlari): ikkala o'yinchi xona egasining so'zlar to'plamini bir xil seed bilan oladi,
 * shuning uchun so'zlar va variantlar tartibi bir xil. Yakuniy ballarni server e'lon qiladi.
 */
export function useRaceDuel<W>(gameId: RoomGameId, cb: {
  onStart: (rng: () => number, deck: W[] | null, state: RoomState) => void;
  /** Raund serverda tugadi (ikkalasi tugatdi yoki vaqt o'tdi) */
  onRoundOver: () => void;
  onRestoreWaiting: () => void;
}) {
  const [oppScore, setOppScore] = useState(0);
  const [oppDone, setOppDone] = useState(false);
  const [finalMine, setFinalMine] = useState<number | null>(null);
  const [active, setActive] = useState(false);
  const [rematch, setRematch] = useState<'me' | 'opp' | null>(null);
  const [closed, setClosed] = useState<CloseCode | null>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const seatRef = useRef(0);

  const room = useGameRoom(gameId, {
    onStart: (st, seat, deck) => {
      seatRef.current = seat;
      setOppScore(0);
      setOppDone(false);
      setFinalMine(null);
      setRematch(null);
      setClosed(null);
      setActive(true);
      cbRef.current.onStart(seededRandom(st.seed), deck as W[] | null, st);
    },
    onRestoreWaiting: () => cbRef.current.onRestoreWaiting(),
    onProgress: p => { setOppScore(p.score); if (p.done) setOppDone(true); },
    onRoundOver: scores => {
      setOppScore(scores[1 - seatRef.current]);
      setFinalMine(scores[seatRef.current]);
      setOppDone(true);
      cbRef.current.onRoundOver();
    },
    onRematchRequest: () => setRematch('opp'),
    onClosed: (_, code) => { setClosed(code); setRematch(null); },
  });

  return {
    room,
    active,
    oppScore,
    oppDone,
    finalMine,
    rematch,
    closed,
    opponentName: room.opponent?.name || 'Raqib',
    opponentOnline: room.opponent?.online !== false && !closed,
    askRematch: () => { setRematch(r => (r === 'opp' ? r : 'me')); room.requestRematch(); },
    exit: () => { room.leave(); setActive(false); setRematch(null); setClosed(null); },
  };
}
