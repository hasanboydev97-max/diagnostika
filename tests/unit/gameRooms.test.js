import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { registerGameRooms } from '../../server/sockets/gameRooms.js';

let httpServer, ioServer, url;
const clients = [];

beforeAll(async () => {
  httpServer = createServer();
  ioServer = new Server(httpServer);
  registerGameRooms(ioServer);
  await new Promise(r => httpServer.listen(0, r));
  url = `http://localhost:${httpServer.address().port}`;
});
afterAll(() => { clients.forEach(c => c.disconnect()); ioServer.close(); httpServer.close(); });

const client = () => { const c = connect(url, { transports: ['websocket'], forceNew: true }); clients.push(c); return c; };
const once = (s, ev) => new Promise(r => s.once(ev, r));
const call = (s, ev, data) => new Promise(r => s.emit(ev, data, r));

describe('2 kishilik o\'yin xonalari', () => {
  it('xona ochish, PIN bilan qo\'shilish, navbat bilan yurish va revansh', async () => {
    const a = client(); const b = client();
    const created = await call(a, 'gr_create', { gameId: 'shashka', name: 'Ali' });
    expect(created.ok).toBe(true);
    const pin = created.state.pin;

    const aStart = once(a, 'gr_start');
    const joined = await call(b, 'gr_join', { pin, gameId: 'shashka', name: 'Vali' });
    expect(joined.ok).toBe(true);
    expect(joined.seat).toBe(1);
    const st = await aStart;
    expect(st.players.map(p => p.name)).toEqual(['Ali', 'Vali']);
    expect(st.turn).toBe(0);

    // Navbati bo'lmagan o'yinchining yurishi uzatilmaydi
    let leaked = false;
    a.once('gr_move', () => { leaked = true; });
    b.emit('gr_move', { pin, move: { x: 1 } });
    const got = once(b, 'gr_move');
    a.emit('gr_move', { pin, move: { from: { r: 5, c: 0 } } });
    expect(await got).toEqual({ seat: 0, move: { from: { r: 5, c: 0 } }, turn: 1 });
    expect(leaked).toBe(false);

    // Revansh: ikkalasi so'rasa yangi raund, birinchi yuruvchi almashadi
    const req = once(b, 'gr_rematch_request');
    a.emit('gr_rematch', { pin });
    await req;
    const restarted = once(a, 'gr_start');
    b.emit('gr_rematch', { pin });
    const st2 = await restarted;
    expect(st2.round).toBe(2);
    expect(st2.turn).toBe(1);

    // Chiqish — xona yopiladi
    const closed = once(b, 'gr_closed');
    a.emit('gr_leave', { pin });
    expect((await closed).reason).toMatch(/Ali/);
  });

  it('noto\'g\'ri PIN, boshqa o\'yin va to\'lgan xonani rad etadi', async () => {
    const a = client(); const b = client(); const c = client();
    expect((await call(a, 'gr_join', { pin: '0000', gameId: 'shashka', name: 'X' })).ok).toBe(false);
    expect((await call(a, 'gr_create', { gameId: 'penalty', name: 'X' })).ok).toBe(false);
    const { state } = await call(a, 'gr_create', { gameId: 'english-words', name: 'A' });
    expect((await call(b, 'gr_join', { pin: state.pin, gameId: 'shashka', name: 'B' })).ok).toBe(false);
    expect((await call(b, 'gr_join', { pin: state.pin, gameId: 'english-words', name: 'B' })).ok).toBe(true);
    expect((await call(c, 'gr_join', { pin: state.pin, gameId: 'english-words', name: 'C' })).ok).toBe(false);

    const p = once(a, 'gr_progress');
    b.emit('gr_progress', { pin: state.pin, score: 42.4, done: true });
    expect(await p).toEqual({ seat: 1, score: 42, done: true });
  });
});
