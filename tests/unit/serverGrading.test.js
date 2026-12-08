/**
 * Integratsion testlar (DB'siz, model mock bilan):
 * - GET /online-tests/:id o'quvchiga javoblarsiz, egasiga to'liq qaytadi
 * - POST /online-test-results serverda baholaydi
 * - Jonli o'yin va duelda javob serverda tekshiriladi
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { createServer } from 'http';
import jwt from 'jsonwebtoken';

const TEST_DOC = {
  id: 'test-1',
  teacherId: 'teacher-1',
  title: 'Mock test',
  questions: [
    { questionText: '2+2=?', options: ['3', '4', '5', '6'], correctOption: '4' },
    { questionText: 'Poytaxt?', options: ['Toshkent', 'Samarqand'], correctOption: 'A' },
  ],
};

const saved = [];

vi.mock('../../server/models/index.js', () => {
  const lean = (v) => ({ lean: async () => v, then: (r) => Promise.resolve(v).then(r) });
  return {
    OnlineTest: { findOne: vi.fn(() => lean(structuredClone(TEST_DOC))) },
    OnlineTestResult: {
      countDocuments: vi.fn(async () => 0),
      // Faqat natijaning birinchi yozilishini ($setOnInsert) yig'amiz — fondagi AI feedback
      // yangilanishlari ($set) vaqtga bog'liq va testni beqaror qiladi
      findOneAndUpdate: vi.fn(async (q, update) => { if (update?.$setOnInsert) saved.push(update.$setOnInsert); return {}; }),
    },
    Teacher: { findById: vi.fn(() => lean({ _id: 'teacher-1', plan: 'premium' })) },
    Result: {},
    TelegramSubscription: {},
  };
});

const { getTestById, submitTestResult } = await import('../../server/controllers/onlineTestController.js');
const { setupSockets } = await import('../../server/sockets/socketManager.js');
const { io: ioClient } = await import('socket.io-client');

function mockRes() {
  const res = { statusCode: 200, body: undefined };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.body = b; return res; };
  return res;
}

const teacherToken = () => jwt.sign({ id: 'teacher-1', role: 'teacher' }, process.env.JWT_SECRET);

describe('GET /online-tests/:id', () => {
  it("o'quvchiga to'g'ri javoblarsiz qaytaradi", async () => {
    const res = mockRes();
    await getTestById({ params: { id: 'test-1' }, headers: {} }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.questions[0]).not.toHaveProperty('correctOption');
    expect(res.body.questions[0].options).toEqual(['3', '4', '5', '6']);
  });

  it("boshqa o'qituvchiga ham javoblarsiz qaytaradi", async () => {
    const other = jwt.sign({ id: 'teacher-2', role: 'teacher' }, process.env.JWT_SECRET);
    const res = mockRes();
    await getTestById({ params: { id: 'test-1' }, headers: { authorization: `Bearer ${other}` } }, res);
    expect(res.body.questions[0]).not.toHaveProperty('correctOption');
  });

  it('test egasiga to\'liq qaytaradi', async () => {
    const res = mockRes();
    await getTestById({ params: { id: 'test-1' }, headers: { authorization: `Bearer ${teacherToken()}` } }, res);
    expect(res.body.questions[0].correctOption).toBe('4');
  });
});

describe('POST /online-test-results', () => {
  it('serverda baholaydi va mijoz score qiymatiga ishonmaydi', async () => {
    const res = mockRes();
    await submitTestResult({
      body: {
        id: 'r1', testId: 'test-1', studentName: 'Ali', score: 999,
        questions: [{ questionText: 'Poytaxt?', options: ['Samarqand', 'Toshkent'] }, { questionText: '2+2=?', options: ['6', '5', '4', '3'] }],
        answers: { 0: 'Toshkent', 1: '5' },
      },
    }, res);
    expect(res.statusCode).toBe(201);
    expect(res.body.score).toBe(1);
    expect(res.body.totalScore).toBe(2);
    expect(res.body.correctness).toEqual([true, false]);
    expect(res.body.questions[0].correctOption).toBe('Toshkent');
    expect(saved.find(r => r.id === 'r1')?.score).toBe(1);
  });
});

describe('Socket: jonli o\'yin va duel', () => {
  let httpServer, url;
  const clients = [];
  const connect = (token) => new Promise((resolve) => {
    const c = ioClient(url, { auth: token ? { token } : {}, transports: ['websocket'], forceNew: true });
    clients.push(c);
    c.on('connect', () => resolve(c));
  });
  const once = (c, ev) => new Promise((r) => c.once(ev, r));

  beforeAll(async () => {
    httpServer = createServer();
    setupSockets(httpServer);
    await new Promise((r) => httpServer.listen(0, r));
    url = `http://localhost:${httpServer.address().port}`;
  });
  afterAll(() => { clients.forEach((c) => c.disconnect()); httpServer.close(); });

  it("jonli o'yinda javobni serverda tekshiradi va qayta javobni rad etadi", async () => {
    const host = await connect(teacherToken());
    host.emit('host_room', { testId: 'test-1' });
    const { pin } = await once(host, 'room_created');

    const student = await connect();
    student.emit('join_room', { pin, name: 'Vali' });
    await once(student, 'joined');
    host.emit('start_game', { pin });
    await once(student, 'game_started');

    const wrong = await student.emitWithAck('submit_answer', { pin, questionIndex: 0, answer: '5', isCorrect: true });
    expect(wrong).toEqual({ ok: true, isCorrect: false });
    const again = await student.emitWithAck('submit_answer', { pin, questionIndex: 0, answer: '4' });
    expect(again.ok).toBe(false);
    const right = await student.emitWithAck('submit_answer', { pin, questionIndex: 1, answer: 'Toshkent' });
    expect(right).toEqual({ ok: true, isCorrect: true });
  });

  it("boshqa o'qituvchining testi bilan xona ochib bo'lmaydi", async () => {
    const other = await connect(jwt.sign({ id: 'teacher-2' }, process.env.JWT_SECRET));
    other.emit('host_room', { testId: 'test-1' });
    expect(await once(other, 'error')).toMatch(/tegishli emas/);
  });

  it('duelda ballni server hisoblaydi', async () => {
    const p1 = await connect();
    p1.emit('create_duel', { testId: 'test-1', name: 'A' });
    const { pin } = await once(p1, 'duel_created');
    const p2 = await connect();
    p2.emit('join_duel', { pin, name: 'B' });
    await once(p1, 'duel_ready');
    p1.emit('start_duel', { pin });
    await once(p1, 'duel_started');

    const r1 = await p1.emitWithAck('duel_answer', { pin, questionIndex: 0, answer: '4' });
    expect(r1).toMatchObject({ ok: true, isCorrect: true, correctAnswer: '4', score: 1 });
    const dup = await p1.emitWithAck('duel_answer', { pin, questionIndex: 0, answer: '4' });
    expect(dup.ok).toBe(false);
    const r2 = await p2.emitWithAck('duel_answer', { pin, questionIndex: 1, answer: 'Samarqand' });
    expect(r2).toMatchObject({ ok: true, isCorrect: false, correctAnswer: 'Toshkent', score: 0 });
  });
});
