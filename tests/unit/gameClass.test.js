/**
 * O'yinlar sinf rejimi: sinf yaratish (premium), o'quvchi kirishi, javoblarni saqlash,
 * hisobotga egalik va o'quvchi tokeni bilan o'qituvchi kontentini ko'rish.
 * MongoDB talab qilinmaydi — modellar mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const PREMIUM = '64b0000000000000000000a1';
const FREE = '64b0000000000000000000a2';
const CLASS_ID = '64b0000000000000000000c1';

const db = { classes: [], answers: [], lastContentMatch: null };
const teachers = {
  [PREMIUM]: { plan: 'premium', role: 'teacher', planExpiresAt: null, schoolName: '' },
  [FREE]: { plan: 'free', role: 'teacher', planExpiresAt: null, schoolName: '' },
};
const lean = v => ({ lean: async () => v, select: () => ({ lean: async () => v }) });

vi.mock('../../server/models/index.js', () => ({
  Teacher: {
    findById: id => ({ select: () => ({ lean: async () => teachers[id] || null }) }),
    find: () => ({ select: () => ({ lean: async () => [] }) }),
  },
}));
vi.mock('../../server/models/GameClass.js', () => ({
  default: {
    countDocuments: async () => db.classes.length,
    create: async doc => { const c = { _id: CLASS_ID, isActive: true, ...doc }; db.classes.push(c); return c; },
    findOne: q => lean(db.classes.find(c => (q.code ? c.code === q.code : String(c._id) === String(q._id))
      && (q.teacherId === undefined || c.teacherId === q.teacherId) && (q.isActive === undefined || c.isActive === q.isActive)) || null),
    findById: id => lean(db.classes.find(c => String(c._id) === String(id)) || null),
    find: () => ({ sort: () => ({ lean: async () => db.classes }) }),
  },
}));
vi.mock('../../server/models/GameAnswer.js', () => ({
  default: {
    insertMany: async docs => { db.answers.push(...docs); return docs; },
    aggregate: async () => [],
  },
}));
vi.mock('../../server/models/GameContent.js', () => ({
  default: { aggregate: async p => { db.lastContentMatch = p[0].$match; return []; } },
}));
vi.mock('../../server/services/aiOrchestrator.js', () => ({ executeResilientTextGen: vi.fn() }));

const { default: gamesRoutes } = await import('../../server/routes/gamesRoutes.js');
const app = express();
app.use(express.json());
app.use('/api/games', gamesRoutes);
const auth = id => `Bearer ${jwt.sign({ id, role: 'teacher' }, process.env.JWT_SECRET)}`;

describe("o'yinlar sinfi", () => {
  beforeEach(() => { db.classes = []; db.answers = []; });

  it("sinfni faqat premium o'qituvchi yaratadi", async () => {
    await request(app).post('/api/games/classes').set('Authorization', auth(FREE)).send({ name: '7-A' }).expect(403);
    const res = await request(app).post('/api/games/classes').set('Authorization', auth(PREMIUM)).send({ name: '7-A' }).expect(201);
    expect(res.body.code).toMatch(/^[A-Z2-9]{6}$/);
  });

  it("o'quvchi kod + ism bilan kiradi va javoblari token egasining ismi bilan saqlanadi", async () => {
    const { body: cls } = await request(app).post('/api/games/classes').set('Authorization', auth(PREMIUM)).send({ name: '7-A' });

    await request(app).post('/api/games/classes/join').send({ code: 'ZZZZZZ', name: 'Ali' }).expect(404);
    await request(app).post('/api/games/classes/join').send({ code: cls.code, name: '<b>' }).expect(400);
    const join = await request(app).post('/api/games/classes/join').send({ code: cls.code.toLowerCase(), name: ' Ali  Valiyev ' }).expect(200);
    expect(join.body).toMatchObject({ className: '7-A', name: 'Ali Valiyev' });

    await request(app).post('/api/games/answers').send({ answers: [{ gameId: 'flag-quiz', isCorrect: true }] }).expect(401);
    const res = await request(app).post('/api/games/answers').set('X-Game-Token', join.body.token).send({
      answers: [
        { gameId: 'flag-quiz', isCorrect: false, topic: 'Afrika', subject: 'Geografiya', timeMs: 4200, studentName: 'Boshqa' },
        { gameId: 'hack', isCorrect: true },
      ],
    }).expect(201);
    expect(res.body.saved).toBe(1);
    expect(db.answers[0]).toMatchObject({ studentName: 'Ali Valiyev', studentKey: 'ali valiyev', topic: 'Afrika', isCorrect: false, timeMs: 4200 });
  });

  it("free tarifdagi o'qituvchi sinfiga kirib bo'lmaydi", async () => {
    db.classes.push({ _id: CLASS_ID, code: 'ABCDEF', teacherId: FREE, name: '5-B', isActive: true });
    await request(app).post('/api/games/classes/join').send({ code: 'ABCDEF', name: 'Ali' }).expect(403);
  });

  it("hisobotni faqat sinf egasi ko'radi", async () => {
    db.classes.push({ _id: CLASS_ID, code: 'ABCDEF', teacherId: PREMIUM, name: '7-A', isActive: true });
    await request(app).get(`/api/games/classes/${CLASS_ID}/report`).set('Authorization', auth(FREE)).expect(404);
    const res = await request(app).get(`/api/games/classes/${CLASS_ID}/report`).set('Authorization', auth(PREMIUM)).expect(200);
    expect(res.body.class.name).toBe('7-A');
  });

  it("sinfga kirgan o'quvchi o'qituvchisining kontentini ham oladi", async () => {
    db.classes.push({ _id: CLASS_ID, code: 'ABCDEF', teacherId: PREMIUM, name: '7-A', isActive: true });
    const join = await request(app).post('/api/games/classes/join').send({ code: 'ABCDEF', name: 'Ali' });
    await request(app).get('/api/games/content/english-words').set('X-Game-Token', join.body.token).expect(200);
    expect(db.lastContentMatch.$or).toEqual([{ visibility: 'global' }, { visibility: 'teacher', createdBy: PREMIUM }]);
  });
});
