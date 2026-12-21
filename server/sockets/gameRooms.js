/**
 * 2 kishilik o'yin xonalari (PIN orqali ulanish).
 *
 * Server o'yin qoidalarini bilmaydi — u faqat ikki o'yinchini bog'laydi:
 *  - turn-based o'yinlar (shashka): yurishni faqat navbatdagi o'yinchi yubora oladi, server navbatni almashtiradi;
 *  - poyga o'yinlari (so'z o'yinlari): ikkala o'yinchiga bir xil `seed` beriladi (bir xil savollar), ballar jonli uzatiladi.
 * Yurishning to'g'riligini har ikki mijoz o'z engine'i bilan tekshiradi.
 */

const ALLOWED = new Set(['shashka', 'english-words', 'russian-words']);
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const RECONNECT_GRACE_MS = 60 * 1000;
const MAX_PAYLOAD = 4000;

const cleanName = (n) => String(n || '').normalize('NFC').replace(/[<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 30) || "O'yinchi";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export function registerGameRooms(io) {
  /** @type {Map<string, any>} */
  const rooms = new Map();

  const publicState = (room) => ({
    pin: room.pin,
    gameId: room.gameId,
    players: room.players.map(p => p ? { name: p.name, online: p.online } : null),
    seed: room.seed,
    round: room.round,
    turn: room.turn,
    started: room.started,
  });

  const destroy = (pin) => {
    const room = rooms.get(pin);
    if (!room) return;
    clearTimeout(room.ttl);
    room.players.forEach(p => p?.leaveTimer && clearTimeout(p.leaveTimer));
    rooms.delete(pin);
  };

  const newPin = () => {
    for (let i = 0; i < 50; i++) {
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      if (!rooms.has(pin)) return pin;
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  };

  const seatOf = (room, socketId) => room.players.findIndex(p => p?.socketId === socketId);

  const startRound = (room) => {
    room.seed = newSeed();
    room.round += 1;
    room.turn = room.round % 2 === 1 ? 0 : 1; // har raundda birinchi yuruvchi almashadi
    room.started = true;
    room.rematch = [false, false];
    io.to(room.pin).emit('gr_start', publicState(room));
  };

  io.on('connection', (socket) => {
    socket.on('gr_create', ({ gameId, name } = {}, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!ALLOWED.has(gameId)) return reply({ ok: false, error: "Bu o'yinda 2 kishilik rejim yo'q" });
      const pin = newPin();
      const room = {
        pin, gameId, round: 0, turn: 0, seed: newSeed(), started: false, rematch: [false, false],
        players: [{ socketId: socket.id, name: cleanName(name), online: true }, null],
        ttl: setTimeout(() => { io.to(pin).emit('gr_closed', { reason: 'Xona vaqti tugadi' }); destroy(pin); }, ROOM_TTL_MS),
      };
      rooms.set(pin, room);
      socket.join(pin);
      reply({ ok: true, seat: 0, state: publicState(room) });
    });

    socket.on('gr_join', ({ pin, gameId, name } = {}, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const room = rooms.get(String(pin || '').trim());
      if (!room) return reply({ ok: false, error: 'Xona topilmadi. PIN kodni tekshiring.' });
      if (room.gameId !== gameId) return reply({ ok: false, error: "Bu PIN boshqa o'yin uchun" });
      const nm = cleanName(name);

      // Uzilib qolgan o'yinchi qaytsa — o'z joyini oladi
      const back = room.players.findIndex(p => p && !p.online && p.name.toLowerCase() === nm.toLowerCase());
      let seat = back;
      if (seat === -1) {
        if (room.players[1]) return reply({ ok: false, error: "Xona to'lgan" });
        seat = 1;
        room.players[1] = { socketId: socket.id, name: nm, online: true };
      } else {
        const p = room.players[seat];
        clearTimeout(p.leaveTimer);
        p.socketId = socket.id;
        p.online = true;
      }
      socket.join(room.pin);
      reply({ ok: true, seat, state: publicState(room) });
      socket.to(room.pin).emit('gr_state', publicState(room));
      if (!room.started) startRound(room);
    });

    socket.on('gr_move', ({ pin, move } = {}) => {
      const room = rooms.get(pin);
      if (!room || !room.started) return;
      const seat = seatOf(room, socket.id);
      if (seat === -1 || seat !== room.turn) return;
      if (JSON.stringify(move ?? null).length > MAX_PAYLOAD) return;
      room.turn = 1 - room.turn;
      socket.to(pin).emit('gr_move', { seat, move, turn: room.turn });
    });

    // Poyga o'yinlari: jonli ball va yakun
    socket.on('gr_progress', ({ pin, score, done } = {}) => {
      const room = rooms.get(pin);
      if (!room) return;
      const seat = seatOf(room, socket.id);
      if (seat === -1) return;
      const s = Number.isFinite(score) ? Math.max(0, Math.min(1e6, Math.round(score))) : 0;
      socket.to(pin).emit('gr_progress', { seat, score: s, done: Boolean(done) });
    });

    // O'yin natijasi (masalan, shashkada taslim bo'lish)
    socket.on('gr_event', ({ pin, type } = {}) => {
      const room = rooms.get(pin);
      if (!room || !['resign', 'draw_offer', 'draw_accept'].includes(type)) return;
      const seat = seatOf(room, socket.id);
      if (seat === -1) return;
      socket.to(pin).emit('gr_event', { seat, type });
    });

    socket.on('gr_rematch', ({ pin } = {}) => {
      const room = rooms.get(pin);
      if (!room) return;
      const seat = seatOf(room, socket.id);
      if (seat === -1 || !room.players[1]) return;
      room.rematch[seat] = true;
      if (room.rematch[0] && room.rematch[1]) startRound(room);
      else socket.to(pin).emit('gr_rematch_request', { seat });
    });

    const leave = (pin, immediate) => {
      const room = rooms.get(pin);
      if (!room) return;
      const seat = seatOf(room, socket.id);
      if (seat === -1) return;
      const p = room.players[seat];
      p.online = false;
      socket.leave(pin);
      io.to(pin).emit('gr_state', publicState(room));
      const finish = () => {
        io.to(pin).emit('gr_closed', { reason: `${p.name} o'yindan chiqdi` });
        destroy(pin);
      };
      if (immediate) finish();
      else p.leaveTimer = setTimeout(finish, RECONNECT_GRACE_MS);
    };

    socket.on('gr_leave', ({ pin } = {}) => leave(pin, true));

    socket.on('disconnect', () => {
      for (const [pin, room] of rooms) {
        if (seatOf(room, socket.id) !== -1) leave(pin, false);
      }
    });
  });
}
