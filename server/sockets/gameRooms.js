/**
 * 2 kishilik o'yin xonalari (PIN yoki havola orqali ulanish).
 *
 * Server o'yin qoidalarini bilmaydi, lekin xona holatining yagona egasi:
 *  - navbatli o'yin (shashka): yurishlar tarixi serverda, uzilib qaytgan o'yinchi uni to'liq oladi;
 *  - poyga (so'z o'yinlari): ikkala o'yinchiga xona egasining bitta so'zlar to'plami va bitta `seed` beriladi,
 *    ballar serverda saqlanadi va raund vaqti tugasa server o'zi yakunlaydi (raqib abadiy kutilmaydi).
 * Yurishning to'g'riligini har ikki mijoz o'z engine'i bilan tekshiradi.
 *
 * O'yinchi maxfiy `token` bilan taniladi (ism bilan emas): aloqa almashsa ham o'z joyiga qaytadi,
 * begona odam esa ismni bilgani bilan uning o'rnini egallay olmaydi.
 */
import { randomBytes, randomInt } from 'node:crypto';

/**
 * raceMs — poyga raundi davomiyligi (mijozdagi GAME_DURATION bilan bir xil)
 * winLead — ballar farqi shunga yetsa raund darhol tugaydi (arqon tortish); g'olibni server belgilaydi
 * levels — xona egasi tanlaydigan qiyinlik darajalari soni
 */
export const GAMES = {
  shashka: { kind: 'turns' },
  'english-words': { kind: 'race', raceMs: 60_000, answerKey: 'english' },
  'russian-words': { kind: 'race', raceMs: 60_000, answerKey: 'russian' },
  'arqon-tortish': { kind: 'race', raceMs: 90_000, winLead: 5, levels: 5 },
};

const DEFAULTS = {
  countdownMs: 3000,
  /** Raund vaqtidan keyin oxirgi ball yetib kelishi uchun */
  raceGraceMs: 8000,
  /** O'yin davomida uzilgan o'yinchini kutish */
  reconnectMs: 90_000,
  /** Raqib hali kelmagan: egasi havolani yuborish uchun boshqa ilovaga o'tishi mumkin */
  waitingMs: 10 * 60_000,
  /** Hech kim hech narsa qilmasa xona yopiladi */
  idleMs: 30 * 60_000,
  maxRooms: 2000,
  /** Bitta manzildan daqiqasiga noto'g'ri PIN (maktabda ko'p telefon bitta IP dan chiqadi) */
  badPinsPerMinute: 60,
};

const MAX_MOVE = 4000;
const MAX_DECK = 200;
const EVENTS = new Set(['resign', 'draw_offer', 'draw_accept']);

const cleanText = (v, max) => String(v ?? '').normalize('NFC').replace(/[<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, max);
const cleanName = (n) => cleanText(n, 30) || "O'yinchi";
const newSeed = () => randomInt(0, 2 ** 31);

/** Xona egasidan kelgan so'zlar to'plami: faqat kerakli maydonlar, cheklangan uzunlikda. Yaroqsiz bo'lsa — null */
export function cleanDeck(deck, answerKey) {
  if (!Array.isArray(deck) || !answerKey) return null;
  const out = [];
  for (const w of deck.slice(0, MAX_DECK)) {
    const uzbek = cleanText(w?.uzbek, 60);
    const answer = cleanText(w?.[answerKey], 60);
    const options = Array.isArray(w?.options) ? w.options.slice(0, 3).map(o => cleanText(o, 60)).filter(Boolean) : [];
    if (uzbek && answer && options.length) out.push({ uzbek, [answerKey]: answer, options });
  }
  return out.length >= 10 ? out : null;
}

export function registerGameRooms(io, overrides = {}) {
  const cfg = { ...DEFAULTS, ...overrides };
  /** @type {Map<string, any>} */
  const rooms = new Map();
  /** @type {Map<string, { n: number, until: number }>} */
  const badPins = new Map();

  const channel = (room) => `game:${room.pin}`;
  const seatOf = (room, socketId) => room.players.findIndex(p => p?.socketId === socketId);

  const publicState = (room) => ({
    pin: room.pin,
    gameId: room.gameId,
    level: room.level,
    players: room.players.map(p => p ? { name: p.name, online: p.online, score: p.score, done: p.done } : null),
    seed: room.seed,
    round: room.round,
    turn: room.turn,
    started: room.started,
  });

  const destroy = (room) => {
    clearTimeout(room.idleTimer);
    clearTimeout(room.raceTimer);
    room.players.forEach(p => clearTimeout(p?.leaveTimer));
    if (rooms.get(room.pin) === room) rooms.delete(room.pin);
    io.in(channel(room)).socketsLeave(channel(room));
  };

  /** code: left — raqib chiqdi, idle — uzoq harakatsizlik */
  const close = (room, code, reason) => {
    io.to(channel(room)).emit('gr_closed', { code, reason });
    destroy(room);
  };

  const touch = (room) => {
    clearTimeout(room.idleTimer);
    room.idleTimer = setTimeout(() => close(room, 'idle', "Uzoq vaqt hech kim o'ynamagani uchun xona yopildi"), cfg.idleMs);
  };

  const newPin = () => {
    for (let i = 0; i < 50; i++) {
      const pin = String(randomInt(1000, 10000));
      if (!rooms.has(pin)) return pin;
    }
    let pin;
    do { pin = String(randomInt(100000, 1000000)); } while (rooms.has(pin));
    return pin;
  };

  const finishRace = (room) => {
    clearTimeout(room.raceTimer);
    if (!room.started || room.over) return;
    room.over = true;
    room.players.forEach(p => { p.done = true; });
    io.to(channel(room)).emit('gr_round_over', { round: room.round, scores: room.players.map(p => p.score) });
  };

  /** Raund faqat ikkala o'yinchi ham onlayn bo'lganda boshlanadi */
  const startRound = (room) => {
    room.seed = newSeed();
    room.round += 1;
    room.turn = room.round % 2 === 1 ? 0 : 1; // har raundda birinchi yuruvchi almashadi
    room.started = true;
    room.over = false;
    room.moves = [];
    room.rematch = [false, false];
    room.players.forEach(p => { p.score = 0; p.done = false; });
    const game = GAMES[room.gameId];
    clearTimeout(room.raceTimer);
    if (game.kind === 'race') room.raceTimer = setTimeout(() => finishRace(room), cfg.countdownMs + game.raceMs + cfg.raceGraceMs);
    io.to(channel(room)).emit('gr_start', { ...publicState(room), startsIn: cfg.countdownMs, deck: room.deck });
  };

  const bothOnline = (room) => room.players.every(p => p?.online);
  const seatPlayer = (name, socket) => ({
    token: randomBytes(16).toString('hex'), socketId: socket.id, name: cleanName(name), online: true, score: 0, done: false, leaveTimer: null,
  });

  const addressOf = (socket) => {
    const fwd = String(socket.handshake.headers['x-forwarded-for'] || '').split(',').pop().trim();
    return fwd || socket.handshake.address;
  };
  const tooManyBadPins = (addr) => { const b = badPins.get(addr); return Boolean(b && b.until > Date.now() && b.n >= cfg.badPinsPerMinute); };
  const countBadPin = (addr) => {
    const now = Date.now();
    if (badPins.size > 5000) for (const [k, v] of badPins) if (v.until <= now) badPins.delete(k);
    const b = badPins.get(addr);
    if (!b || b.until <= now) badPins.set(addr, { n: 1, until: now + 60_000 });
    else b.n += 1;
  };

  io.on('connection', (socket) => {
    /** Har hodisa: ma'lumot har doim obyekt, ack har doim funksiya — noto'g'ri paket serverni yiqitmaydi */
    const on = (event, handler) => socket.on(event, (...args) => {
      const ack = typeof args[args.length - 1] === 'function' ? args.pop() : () => {};
      const data = args[0] && typeof args[0] === 'object' ? args[0] : {};
      try {
        handler(data, ack);
      } catch (err) {
        console.error(`[GameRooms] ${event}:`, err);
        ack({ ok: false, error: 'Server xatosi' });
      }
    });

    const roomFor = (data) => {
      const room = rooms.get(String(data.pin ?? '').trim());
      const seat = room ? seatOf(room, socket.id) : -1;
      return seat === -1 ? null : { room, seat };
    };

    /** Bitta socket — bitta xona: yangisi ochilsa eskisi yopiladi */
    const leaveOthers = () => {
      for (const room of [...rooms.values()]) if (seatOf(room, socket.id) !== -1) leave(room, true);
    };

    const leave = (room, immediate) => {
      const p = room.players[seatOf(room, socket.id)];
      if (!p) return;
      p.online = false;
      socket.leave(channel(room));
      clearTimeout(p.leaveTimer);
      const finish = () => close(room, 'left', `${p.name} o'yindan chiqdi`);
      if (immediate) { finish(); return; }
      socket.to(channel(room)).emit('gr_state', publicState(room));
      p.leaveTimer = setTimeout(finish, room.started ? cfg.reconnectMs : cfg.waitingMs);
    };

    on('gr_create', ({ gameId, name, deck, level }, ack) => {
      if (!Object.hasOwn(GAMES, String(gameId))) return ack({ ok: false, error: "Bu o'yinda 2 kishilik rejim yo'q" });
      leaveOthers();
      if (rooms.size >= cfg.maxRooms) return ack({ ok: false, error: "Hozir xonalar band. Birozdan keyin urinib ko'ring." });
      const player = seatPlayer(name, socket);
      const room = {
        pin: newPin(), gameId, level: Number.isInteger(level) && level >= 1 && level <= (GAMES[gameId].levels ?? 0) ? level : 1, deck: cleanDeck(deck, GAMES[gameId].answerKey), round: 0, turn: 0, seed: newSeed(),
        started: false, over: false, moves: [], rematch: [false, false], players: [player, null], idleTimer: null, raceTimer: null,
      };
      rooms.set(room.pin, room);
      touch(room);
      socket.join(channel(room));
      ack({ ok: true, seat: 0, token: player.token, state: publicState(room) });
    });

    const findByPin = (pin, ack) => {
      const addr = addressOf(socket);
      if (tooManyBadPins(addr)) { ack({ ok: false, error: "Juda ko'p noto'g'ri kod kiritildi. Bir daqiqadan keyin urinib ko'ring." }); return null; }
      const room = rooms.get(String(pin ?? '').trim());
      if (!room) { countBadPin(addr); ack({ ok: false, error: "Bunday xona yo'q. Kodni do'stingizdan qayta so'rang." }); return null; }
      return room;
    };

    /** Kod qaysi o'yinniki: portalda kodni kiritgan o'quvchi to'g'ri o'yinga yo'naltiriladi */
    on('gr_peek', ({ pin }, ack) => {
      const room = findByPin(pin, ack);
      if (room) ack({ ok: true, gameId: room.gameId, host: room.players[0].name, full: Boolean(room.players[1]) });
    });

    on('gr_join', ({ pin, gameId, name }, ack) => {
      const room = findByPin(pin, ack);
      if (!room) return;
      if (room.gameId !== gameId) return ack({ ok: false, error: "Bu kod boshqa o'yin uchun", gameId: room.gameId });
      if (seatOf(room, socket.id) !== -1) return ack({ ok: false, error: 'Bu xonani siz ochgansiz' });
      if (room.players[1]) return ack({ ok: false, error: "Xona to'lgan. Do'stingiz yangi xona ochsin." });
      leaveOthers();
      const player = seatPlayer(name, socket);
      room.players[1] = player;
      touch(room);
      socket.join(channel(room));
      ack({ ok: true, seat: 1, token: player.token, state: publicState(room) });
      socket.to(channel(room)).emit('gr_state', publicState(room));
      if (bothOnline(room)) startRound(room);
    });

    /** Aloqa tiklandi yoki sahifa yangilandi: token bilan o'z joyiga qaytish, o'tkazib yuborilgan hamma narsa bilan */
    on('gr_resume', ({ pin, token }, ack) => {
      const room = rooms.get(String(pin ?? '').trim());
      const seat = room && typeof token === 'string' ? room.players.findIndex(p => p?.token === token) : -1;
      if (seat === -1) return ack({ ok: false, error: 'Xona yopilgan' });
      const p = room.players[seat];
      if (p.socketId !== socket.id) {
        // Eski ulanish serverda hali «tirik» bo'lishi mumkin — joy yangi ulanishga o'tadi
        const old = io.sockets.sockets.get(p.socketId);
        p.socketId = socket.id;
        if (old) {
          old.leave(channel(room));
          old.emit('gr_closed', { code: 'replaced', reason: "O'yin boshqa oynada davom etmoqda" });
        }
      }
      clearTimeout(p.leaveTimer);
      p.online = true;
      touch(room);
      socket.join(channel(room));
      ack({ ok: true, seat, state: publicState(room), moves: room.moves, over: room.over, deck: room.deck });
      socket.to(channel(room)).emit('gr_state', publicState(room));
      if (!room.started && bothOnline(room)) startRound(room);
    });

    /** ply — yurishning tartib raqami: qayta yuborilgan yurish ikki marta hisoblanmaydi */
    on('gr_move', (data, ack) => {
      const at = roomFor(data);
      if (!at?.room.started) return ack({ ok: false });
      const { room, seat } = at;
      const ply = Number.isInteger(data.ply) ? data.ply : room.moves.length;
      if (data.round !== undefined && data.round !== room.round) return ack({ ok: false });
      if (ply < room.moves.length) return ack({ ok: room.moves[ply].seat === seat });
      if (ply !== room.moves.length || seat !== room.turn) return ack({ ok: false });
      if (JSON.stringify(data.move ?? null).length > MAX_MOVE) return ack({ ok: false });
      room.moves.push({ seat, move: data.move });
      room.turn = 1 - room.turn;
      touch(room);
      ack({ ok: true });
      socket.to(channel(room)).emit('gr_move', { seat, move: data.move, turn: room.turn, ply });
    });

    // Poyga o'yinlari: jonli ball va yakun
    on('gr_progress', (data) => {
      const at = roomFor(data);
      if (!at?.room.started) return;
      const { room, seat } = at;
      const p = room.players[seat];
      if (room.over || p.done || (data.round !== undefined && data.round !== room.round)) return;
      p.score = Number.isFinite(data.score) ? Math.max(0, Math.min(1e6, Math.round(data.score))) : 0;
      p.done = Boolean(data.done);
      touch(room);
      socket.to(channel(room)).emit('gr_progress', { seat, score: p.score, done: p.done });
      const { kind, winLead } = GAMES[room.gameId];
      const pulled = winLead && Math.abs(room.players[0].score - room.players[1].score) >= winLead;
      if (kind === 'race' && (pulled || room.players.every(x => x?.done))) finishRace(room);
    });

    on('gr_event', (data) => {
      const at = roomFor(data);
      if (!at || !EVENTS.has(data.type)) return;
      if (data.type === 'resign') at.room.over = true;
      touch(at.room);
      socket.to(channel(at.room)).emit('gr_event', { seat: at.seat, type: data.type });
    });

    on('gr_rematch', (data) => {
      const at = roomFor(data);
      if (!at?.room.players[1]) return;
      const { room, seat } = at;
      room.rematch[seat] = true;
      touch(room);
      if (room.rematch.every(Boolean)) startRound(room);
      else socket.to(channel(room)).emit('gr_rematch_request', { seat });
    });

    on('gr_leave', (data) => { const at = roomFor(data); if (at) leave(at.room, true); });

    socket.on('disconnect', () => {
      for (const room of [...rooms.values()]) if (seatOf(room, socket.id) !== -1) leave(room, false);
    });
  });
}
