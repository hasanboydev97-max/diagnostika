/**
 * Natijaga kirish (PIN → token) xavfsizligi testlari.
 * MongoDB talab qilinmaydi — modellar mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// ─── Mock: modellar va Telegram ─────────────────────────────────────────────
const store = { results: [], online: [] };

const matches = (doc, q) => {
  if (!q) return true;
  if (q.$or) return q.$or.some(sub => matches(doc, sub));
  return Object.entries(q).every(([k, v]) => {
    if (v instanceof RegExp) return v.test(doc[k]);
    if (v && typeof v === 'object' && '$in' in v) return v.$in.includes(doc[k]);
    return String(doc[k]) === String(v);
  });
};
const lean = value => ({ lean: async () => value, sort: () => ({ limit: () => ({ lean: async () => value }) }) });

vi.mock('../../server/models/index.js', () => ({
  Result: {
    findOne: q => lean(store.results.find(d => matches(d, q)) || null),
    find: q => lean(store.results.filter(d => matches(d, q))),
    exists: async q => (store.results.some(d => matches(d, q)) ? { _id: 'x' } : null),
    create: async d => { store.results.push({ ...d }); return d; },
    findOneAndUpdate: async (q, d) => {
      const i = store.results.findIndex(x => matches(x, q));
      store.results[i] = { ...store.results[i], ...d };
    },
    updateOne: async (q, { $set }) => {
      const doc = store.results.find(x => matches(x, q));
      Object.assign(doc, $set);
    },
  },
  OnlineTestResult: {
    findOne: q => lean(store.online.find(d => matches(d, q)) || null),
    find: q => lean(store.online.filter(d => matches(d, q))),
  },
}));
vi.mock('../../server/services/telegramBot.js', () => ({
  broadcastResultToTelegram: vi.fn(async () => {}),
}));

const { default: resultRoutes } = await import('../../server/routes/resultRoutes.js');
const { signResultToken, verifyResultToken, pinMatches, toPublicResult } = await import('../../server/utils/resultAccess.js');

const app = express();
app.use(express.json());
app.use('/api', resultRoutes);

const teacherToken = () => jwt.sign({ id: 't1', role: 'teacher' }, process.env.JWT_SECRET);

beforeEach(() => {
  store.results = [
    { id: '123456', pin: '4321', studentName: 'Ali Valiyev', grade: '5', totalScore: 80, aiSummaryText: 'old' },
    { id: '654321', pin: '1111', studentName: 'Boshqa Bola', grade: '6', totalScore: 50 },
  ];
  store.online = [];
});

describe('resultAccess utils', () => {
  it('token faqat o\'z natijasi uchun yaroqli', () => {
    const t = signResultToken('123456');
    expect(verifyResultToken(t)).toBe('123456');
    expect(verifyResultToken('garbage')).toBeNull();
  });

  it('boshqa maqsaddagi JWT (o\'qituvchi tokeni) natija tokeni sifatida qabul qilinmaydi', () => {
    expect(verifyResultToken(teacherToken())).toBeNull();
  });

  it('pinMatches: bo\'sh yoki noto\'g\'ri PIN rad etiladi', () => {
    expect(pinMatches('4321', '4321')).toBe(true);
    expect(pinMatches('4321', '4320')).toBe(false);
    expect(pinMatches(undefined, '')).toBe(false);
    expect(pinMatches('4321', '43210')).toBe(false);
  });

  it('toPublicResult PIN ni olib tashlaydi', () => {
    expect(toPublicResult({ id: '1', pin: '9' })).toEqual({ id: '1' });
  });
});

describe('GET /api/results/:id', () => {
  it('tokensiz — 401, PIN oshkor qilinmaydi', async () => {
    const res = await request(app).get('/api/results/123456');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('RESULT_PIN_REQUIRED');
    expect(JSON.stringify(res.body)).not.toContain('4321');
  });

  it('to\'g\'ri token bilan — natija, lekin PIN siz', async () => {
    const res = await request(app).get('/api/results/123456').set('X-Result-Token', signResultToken('123456'));
    expect(res.status).toBe(200);
    expect(res.body.studentName).toBe('Ali Valiyev');
    expect(res.body.pin).toBeUndefined();
  });

  it('boshqa natijaning tokeni bilan — 401', async () => {
    const res = await request(app).get('/api/results/123456').set('X-Result-Token', signResultToken('654321'));
    expect(res.status).toBe(401);
  });

  it('o\'qituvchi — to\'liq natija (PIN bilan)', async () => {
    const res = await request(app).get('/api/results/123456').set('Authorization', `Bearer ${teacherToken()}`);
    expect(res.status).toBe(200);
    expect(res.body.pin).toBe('4321');
  });
});

describe('POST /api/results/:id/access', () => {
  it('to\'g\'ri PIN — token va PIN siz natija', async () => {
    const res = await request(app).post('/api/results/123456/access').send({ pin: '4321' });
    expect(res.status).toBe(200);
    expect(verifyResultToken(res.body.accessToken)).toBe('123456');
    expect(res.body.result.pin).toBeUndefined();
  });

  it('noto\'g\'ri PIN va mavjud bo\'lmagan ID — bir xil 401 javob', async () => {
    const wrong = await request(app).post('/api/results/123456/access').send({ pin: '0000' });
    const missing = await request(app).post('/api/results/999999/access').send({ pin: '0000' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body).toEqual(missing.body);
  });

  it('PIN yuborilmasa — 400 (validatsiya)', async () => {
    const res = await request(app).post('/api/results/123456/access').send({});
    expect(res.status).toBe(400);
    expect(res.body.details?.[0]?.field).toBe('pin');
  });
});

describe('GET /api/student-results/:name', () => {
  it('tokensiz — 401 (avval ismni bilgan har kim ko\'ra olardi)', async () => {
    const res = await request(app).get('/api/student-results/Ali%20Valiyev');
    expect(res.status).toBe(401);
  });

  it('shu o\'quvchining tokeni bilan — natijalar, PIN siz', async () => {
    const res = await request(app)
      .get('/api/student-results/ali%20valiyev')
      .set('X-Result-Tokens', signResultToken('123456'));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].pin).toBeUndefined();
    expect(verifyResultToken(res.body[0].accessToken)).toBe('123456');
  });

  it('boshqa o\'quvchining tokeni bilan — 401', async () => {
    const res = await request(app)
      .get('/api/student-results/Ali%20Valiyev')
      .set('X-Result-Tokens', signResultToken('654321'));
    expect(res.status).toBe(401);
  });
});

describe('POST /api/results', () => {
  it('yangi natija — kirish tokeni qaytariladi', async () => {
    const res = await request(app).post('/api/results').send({ id: '777777', pin: '1234', studentName: 'Yangi' });
    expect(res.status).toBe(200);
    expect(verifyResultToken(res.body.accessToken)).toBe('777777');
  });

  it('mavjud natijaning AI matnini tokensiz o\'zgartirib bo\'lmaydi', async () => {
    const res = await request(app).post('/api/results').send({ id: '123456', aiSummaryText: 'hacked' });
    expect(res.status).toBe(403);
    expect(store.results[0].aiSummaryText).toBe('old');
  });

  it('token bilan faqat AI maydonlari yangilanadi', async () => {
    const res = await request(app)
      .post('/api/results')
      .set('X-Result-Token', signResultToken('123456'))
      .send({ id: '123456', aiSummaryText: 'new', totalScore: 100 });
    expect(res.status).toBe(200);
    expect(store.results[0].aiSummaryText).toBe('new');
    expect(store.results[0].totalScore).toBe(80);
  });

  it('noto\'g\'ri turdagi ma\'lumot — 400', async () => {
    const res = await request(app).post('/api/results').send({ id: '1', totalScore: 'yuz' });
    expect(res.status).toBe(400);
  });
});
