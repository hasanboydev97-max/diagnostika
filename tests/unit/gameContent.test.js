/**
 * O'yinlar kontenti: sxemalar, seed to'liqligi, ko'rinish qoidalari va tahrirlash huquqlari.
 * MongoDB talab qilinmaydi — GameContent modeli mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const TEACHER = 'teacher-1';
const ID = { mine: '64b000000000000000000a01', other: '64b000000000000000000a02', seed: '64b000000000000000000a03' };
const OTHER = 'teacher-2';
const state = { lastMatch: null, docs: {}, inserted: [] };

const makeDoc = (id, over) => ({
  _id: id, gameId: 'match-master', visibility: 'teacher', createdBy: TEACHER, payload: { itemA: 'Suv', itemB: 'H2O', category: 'Kimyo' },
  subject: 'Kimyo', grade: null, topic: '', difficulty: 2, isActive: true,
  markModified() {}, async save() { state.saved = this; }, async deleteOne() { state.deleted = this._id; },
  ...over,
});

vi.mock('../../server/models/GameContent.js', () => ({
  default: {
    aggregate: vi.fn(async pipeline => { state.lastMatch = pipeline[0].$match; return []; }),
    create: vi.fn(async doc => { state.created = doc; return { _id: 'new-id' }; }),
    insertMany: vi.fn(async docs => { state.inserted = docs; return docs; }),
    findById: vi.fn(async id => state.docs[id] || null),
  },
}));
vi.mock('../../server/services/aiOrchestrator.js', () => ({ executeResilientTextGen: vi.fn() }));

const { validateContentItem } = await import('../../server/config/gameContent.js');
const { buildSeedItems } = await import('../../server/scripts/gameContentSeedData.js');
const { default: gamesRoutes } = await import('../../server/routes/gamesRoutes.js');

const app = express();
app.use(express.json());
app.use('/api/games', gamesRoutes);
const token = (id, role = 'teacher') => `Bearer ${jwt.sign({ id, role }, process.env.JWT_SECRET)}`;

describe('validateContentItem', () => {
  it("to'g'ri elementni qabul qiladi va standart fan/til qo'yadi", () => {
    const r = validateContentItem('english-words', { payload: { uzbek: 'Olma', english: 'Apple', options: ['Pear', 'Plum', 'Melon'] } });
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ type: 'word', subject: 'Ingliz tili', language: 'en', difficulty: 2 });
  });

  it("noto'g'ri elementlarni sababini aytib rad etadi", () => {
    expect(validateContentItem('english-words', { payload: { uzbek: 'Olma', english: 'Apple', options: ['Apple', 'Plum', 'Melon'] } }).ok).toBe(false);
    expect(validateContentItem('global-trivia', { payload: { question: '2+2?', correctAnswer: '5', options: ['1', '2', '3', '4'] } }).ok).toBe(false);
    expect(validateContentItem('flag-quiz', { payload: { name: 'X', capital: 'Y', code: 'xyz', region: 'Z' } }).ok).toBe(false);
    expect(validateContentItem('nope', { payload: {} }).ok).toBe(false);
    expect(validateContentItem('match-master', { payload: { itemA: 'A', itemB: 'B' }, grade: 12 }).ok).toBe(false);
  });
});

describe('seed', () => {
  it("o'yinlardagi barcha kontentni yo'qotmasdan tayyorlaydi (195 davlat bilan)", async () => {
    const { items, errors } = await buildSeedItems();
    expect(errors).toEqual([]);
    const count = id => items.filter(i => i.gameId === id).length;
    expect(count('english-words')).toBe(131);
    expect(count('russian-words')).toBe(131);
    expect(count('flag-quiz')).toBe(195);
    expect(count('global-trivia')).toBe(48);
    expect(new Set(items.map(i => i.seedKey)).size).toBe(items.length);
    expect(items.every(i => i.visibility === 'global' && i.source === 'seed')).toBe(true);
  });
});

describe('GET /api/games/content/:gameId', () => {
  it("login'siz faqat global kontent so'raladi", async () => {
    const res = await request(app).get('/api/games/content/flag-quiz?difficulty=1&limit=10');
    expect(res.status).toBe(200);
    expect(state.lastMatch.$or).toEqual([{ visibility: 'global' }]);
    expect(state.lastMatch.difficulty).toBe(1);
  });

  it("o'qituvchi o'z kontentini ham ko'radi", async () => {
    await request(app).get('/api/games/content/match-master').set('Authorization', token(TEACHER));
    expect(state.lastMatch.$or).toEqual([{ visibility: 'global' }, { visibility: 'teacher', createdBy: TEACHER }]);
  });

  it("noma'lum o'yin uchun 400", async () => {
    expect((await request(app).get('/api/games/content/hack')).status).toBe(400);
  });
});

describe('kontent muharriri', () => {
  beforeEach(() => {
    state.docs = {
      [ID.mine]: makeDoc(ID.mine),
      [ID.other]: makeDoc(ID.other, { createdBy: OTHER }),
      [ID.seed]: makeDoc(ID.seed, { visibility: 'global', createdBy: null }),
    };
  });

  it("login'siz kirib bo'lmaydi", async () => {
    expect((await request(app).post('/api/games/content-manage').send({})).status).toBe(401);
  });

  it("o'qituvchi qo'shgan element faqat unga ko'rinadigan bo'ladi, admin qo'shgani — hammaga", async () => {
    const body = { gameId: 'match-master', payload: { itemA: 'Temir', itemB: 'Fe', category: 'Kimyo' } };
    await request(app).post('/api/games/content-manage').set('Authorization', token(TEACHER)).send(body).expect(201);
    expect(state.created).toMatchObject({ createdBy: TEACHER, visibility: 'teacher', source: 'manual' });
    await request(app).post('/api/games/content-manage').set('Authorization', token('admin-1', 'admin')).send(body).expect(201);
    expect(state.created.visibility).toBe('global');
  });

  it("o'qituvchi faqat o'z elementini tahrirlaydi; seed kontentni faqat admin", async () => {
    const upd = { payload: { itemA: 'Oltin', itemB: 'Au', category: 'Kimyo' } };
    await request(app).put(`/api/games/content-manage/${ID.mine}`).set('Authorization', token(TEACHER)).send(upd).expect(200);
    await request(app).put(`/api/games/content-manage/${ID.other}`).set('Authorization', token(TEACHER)).send(upd).expect(403);
    await request(app).put(`/api/games/content-manage/${ID.seed}`).set('Authorization', token(TEACHER)).send(upd).expect(403);
    await request(app).delete(`/api/games/content-manage/${ID.seed}`).set('Authorization', token('admin-1', 'admin')).expect(200);
  });

  it("ommaviy importda yaroqlilarini saqlaydi, xatolarini qator raqami bilan qaytaradi", async () => {
    const res = await request(app).post('/api/games/content-manage/bulk').set('Authorization', token(TEACHER)).send({
      gameId: 'english-words',
      items: [
        { payload: { uzbek: 'Kitob', english: 'Book', options: ['Pen', 'Desk', 'Bag'] }, grade: 5 },
        { payload: { uzbek: 'Ruchka', english: 'Pen', options: ['Pen', 'Desk', 'Bag'] } },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.inserted).toBe(1);
    expect(res.body.errors).toHaveLength(1);
    expect(res.body.errors[0].index).toBe(1);
    expect(state.inserted[0]).toMatchObject({ grade: 5, source: 'import', visibility: 'teacher' });
  });
});
