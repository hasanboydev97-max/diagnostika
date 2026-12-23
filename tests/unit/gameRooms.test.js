import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { registerGameRooms, cleanDeck, GAMES } from '../../server/sockets/gameRooms.js';
import { WIN_LEAD, DURATION, LEVELS } from '../../src/games/tug/engine.ts';
import { normalizePacket } from '../../server/sockets/socketManager.js';

let httpServer, ioServer, url;
const clients = [];

beforeAll(async () => {
  httpServer = createServer();
  ioServer = new Server(httpServer);
  // Testda vaqtlar qisqa: sanoq 50 ms, poyga 300 ms, kutish 300 ms
  registerGameRooms(ioServer, { countdownMs: 50, raceGraceMs: 100, reconnectMs: 300, waitingMs: 300 });
  await new Promise(r => httpServer.listen(0, r));
  url = `http://localhost:${httpServer.address().port}`;
});
afterAll(() => { clients.forEach(c => c.disconnect()); ioServer.close(); httpServer.close(); });

const client = () => { const c = connect(url, { transports: ['websocket'], forceNew: true }); clients.push(c); return c; };
const once = (s, ev) => new Promise(r => s.once(ev, r));
const call = (s, ev, data) => new Promise(r => s.emit(ev, data, r));
const wait = ms => new Promise(r => setTimeout(r, ms));

async function pair(gameId = 'shashka') {
  const a = client(); const b = client();
  const created = await call(a, 'gr_create', { gameId, name: 'Ali' });
  const aStart = once(a, 'gr_start');
  const joined = await call(b, 'gr_join', { pin: created.state.pin, gameId, name: 'Vali' });
  const start = await aStart;
  return { a, b, pin: created.state.pin, aToken: created.token, bToken: joined.token, start, joined };
}

describe("2 kishilik o'yin xonalari", () => {
  it("xona, qo'shilish, sanoq, navbat bilan yurish va revansh", async () => {
    const { a, b, pin, start, joined } = await pair();
    expect(joined.seat).toBe(1);
    expect(start.players.map(p => p.name)).toEqual(['Ali', 'Vali']);
    expect(start.startsIn).toBe(50);
    expect(start.turn).toBe(0);

    // Navbati bo'lmagan o'yinchining yurishi rad etiladi
    expect((await call(b, 'gr_move', { pin, ply: 0, move: { x: 1 } })).ok).toBe(false);
    const got = once(b, 'gr_move');
    expect((await call(a, 'gr_move', { pin, ply: 0, move: { m: 1 } })).ok).toBe(true);
    expect(await got).toEqual({ seat: 0, move: { m: 1 }, turn: 1, ply: 0 });
    // Bir xil yurishni qayta yuborish (aloqa tiklanganda) ikki marta hisoblanmaydi
    expect((await call(a, 'gr_move', { pin, ply: 0, move: { m: 1 } })).ok).toBe(true);
    expect((await call(b, 'gr_move', { pin, ply: 1, move: { m: 2 } })).ok).toBe(true);

    const req = once(b, 'gr_rematch_request');
    a.emit('gr_rematch', { pin });
    await req;
    const restarted = once(a, 'gr_start');
    b.emit('gr_rematch', { pin });
    const st2 = await restarted;
    expect(st2.round).toBe(2);
    expect(st2.turn).toBe(1);

    const closed = once(b, 'gr_closed');
    a.emit('gr_leave', { pin });
    expect(await closed).toMatchObject({ code: 'left' });
  });

  it("aloqasi almashgan o'yinchi token bilan qaytadi va o'tkazib yuborilgan yurishni oladi", async () => {
    const { a, b, pin, bToken } = await pair();
    b.disconnect();
    await wait(50);
    expect((await call(a, 'gr_move', { pin, ply: 0, move: { m: 'offline' } })).ok).toBe(true);
    const b2 = client();
    const back = await call(b2, 'gr_resume', { pin, token: bToken });
    expect(back).toMatchObject({ ok: true, seat: 1, moves: [{ seat: 0, move: { m: 'offline' } }] });
    expect(back.state.turn).toBe(1);
  });

  it("eski ulanish hali tirik bo'lsa ham joy yangisiga o'tadi, eskisi xabar oladi", async () => {
    const { b, pin, bToken } = await pair();
    const replaced = once(b, 'gr_closed');
    const b2 = client();
    expect((await call(b2, 'gr_resume', { pin, token: bToken })).ok).toBe(true);
    expect(await replaced).toMatchObject({ code: 'replaced' });
  });

  it("begona odam ism bilan joyni egallay olmaydi, noto'g'ri token rad etiladi", async () => {
    const { b, pin } = await pair();
    b.disconnect();
    await wait(50);
    const x = client();
    expect((await call(x, 'gr_join', { pin, gameId: 'shashka', name: 'Vali' })).ok).toBe(false);
    expect((await call(x, 'gr_resume', { pin, token: 'soxta' })).ok).toBe(false);
  });

  it("qaytmagan raqib kutish vaqtidan keyin xonani yopadi", async () => {
    const { a, b } = await pair();
    const closed = once(a, 'gr_closed');
    b.disconnect();
    expect(await closed).toMatchObject({ code: 'left' });
  });

  it("poyga: egasining so'zlari ikkalasiga beriladi, vaqt tugasa server raundni o'zi yopadi", async () => {
    const deck = Array.from({ length: 12 }, (_, i) => ({ uzbek: `so'z ${i}`, english: `word ${i}`, options: ['a', 'b', 'c'], extra: '<x>' }));
    const a = client(); const b = client();
    const created = await call(a, 'gr_create', { gameId: 'english-words', name: 'A', deck });
    const bStart = once(b, 'gr_start');
    await call(b, 'gr_join', { pin: created.state.pin, gameId: 'english-words', name: 'B' });
    const st = await bStart;
    expect(st.deck).toHaveLength(12);
    expect(st.deck[0]).toEqual({ uzbek: "so'z 0", english: 'word 0', options: ['a', 'b', 'c'] });

    const p = once(a, 'gr_progress');
    b.emit('gr_progress', { pin: created.state.pin, round: 1, score: 42.4 });
    expect(await p).toEqual({ seat: 1, score: 42, done: false });
    // Ikkalasi tugatsa — darhol natija
    const over = once(a, 'gr_round_over');
    a.emit('gr_progress', { pin: created.state.pin, round: 1, score: 30, done: true });
    b.emit('gr_progress', { pin: created.state.pin, round: 1, score: 50, done: true });
    expect(await over).toEqual({ round: 1, scores: [30, 50] });
  });

  it("arqon tortish: daraja ikkalasiga beriladi, farq 5 ga yetsa server raundni darhol yakunlaydi", async () => {
    const a = client(); const b = client();
    const { state } = await call(a, 'gr_create', { gameId: 'arqon-tortish', name: 'A', level: 4 });
    const bStart = once(b, 'gr_start');
    await call(b, 'gr_join', { pin: state.pin, gameId: 'arqon-tortish', name: 'B' });
    expect((await bStart).level).toBe(4);

    let ended = false;
    const over = once(b, 'gr_round_over').then(r => { ended = true; return r; });
    b.emit('gr_progress', { pin: state.pin, round: 1, score: 2 });
    await wait(30);
    a.emit('gr_progress', { pin: state.pin, round: 1, score: 6 });
    await wait(30);
    expect(ended).toBe(false);
    a.emit('gr_progress', { pin: state.pin, round: 1, score: 7 });
    expect(await over).toEqual({ round: 1, scores: [7, 2] });

    const bad = await call(client(), 'gr_create', { gameId: 'arqon-tortish', name: 'C', level: 99 });
    expect(bad.state.level).toBe(1);
  });

  it("noto'g'ri PIN, boshqa o'yin, to'lgan xona va boshqa o'yin kodi", async () => {
    const a = client(); const b = client(); const c = client();
    expect((await call(a, 'gr_join', { pin: '0000', gameId: 'shashka', name: 'X' })).ok).toBe(false);
    expect((await call(a, 'gr_create', { gameId: 'penalty', name: 'X' })).ok).toBe(false);
    const { state } = await call(a, 'gr_create', { gameId: 'english-words', name: 'A' });
    expect(await call(c, 'gr_peek', { pin: state.pin })).toMatchObject({ ok: true, gameId: 'english-words', host: 'A' });
    expect(await call(b, 'gr_join', { pin: state.pin, gameId: 'shashka', name: 'B' })).toMatchObject({ ok: false, gameId: 'english-words' });
    expect((await call(b, 'gr_join', { pin: state.pin, gameId: 'english-words', name: 'B' })).ok).toBe(true);
    expect((await call(c, 'gr_join', { pin: state.pin, gameId: 'english-words', name: 'C' })).ok).toBe(false);
  });

  it("bo'sh yoki noto'g'ri paket serverni yiqitmaydi", async () => {
    const errors = [];
    const onErr = e => errors.push(e);
    process.on('uncaughtException', onErr);
    const a = client();
    a.emit('gr_move', null);
    a.emit('gr_join', 'x');
    a.emit('gr_create');
    expect((await call(a, 'gr_create', { gameId: 'shashka', name: 'Ok' })).ok).toBe(true);
    process.off('uncaughtException', onErr);
    expect(errors).toEqual([]);
  });
});

describe('yordamchilar', () => {
  it('arqon tortish qoidalari server va mijozda bir xil', () => {
    expect(GAMES['arqon-tortish']).toMatchObject({ winLead: WIN_LEAD, raceMs: DURATION * 1000, levels: LEVELS.length });
  });

  it("so'zlar to'plami tozalanadi, kam bo'lsa rad etiladi", () => {
    expect(cleanDeck([{ uzbek: 'a', english: 'b', options: ['c'] }], 'english')).toBeNull();
    expect(cleanDeck('x', 'english')).toBeNull();
    const deck = cleanDeck(Array.from({ length: 300 }, () => ({ uzbek: ' <b>olma</b> ', english: 'apple', options: ['x', 'y', 'z', 'w'] })), 'english');
    expect(deck).toHaveLength(200);
    expect(deck[0]).toEqual({ uzbek: 'bolma/b', english: 'apple', options: ['x', 'y', 'z'] });
  });

  it("socket paketi har doim obyekt ma'lumotga ega bo'ladi", () => {
    const ack = () => {};
    expect(normalizePacket(['join_room', null])).toEqual(['join_room', {}]);
    expect(normalizePacket(['join_room', ack])).toEqual(['join_room', {}, ack]);
    expect(normalizePacket(['join_room', 'pin'])).toEqual(['join_room', {}]);
    expect(normalizePacket(['join_room', { pin: '1' }])).toEqual(['join_room', { pin: '1' }]);
  });
});
