/**
 * Super Admin API: ruxsatlar, validatsiya va natija foizi.
 * MongoDB talab qilinmaydi — modellar mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const ADMIN_ID = '64b000000000000000000001';
const TEACHER_ID = '64b000000000000000000002';
const OTHER_ADMIN_ID = '64b000000000000000000003';

const db = { teachers: [], deletedTests: 0 };

vi.mock('../../server/models/index.js', () => ({
  Teacher: {
    findByIdAndUpdate: (id, update) => {
      const t = db.teachers.find(x => x._id === id);
      if (t) Object.assign(t, update);
      return { select: () => ({ lean: async () => t || null }) };
    },
    findById: id => ({ select: async () => db.teachers.find(x => x._id === id) || null }),
    findByIdAndDelete: async id => { db.teachers = db.teachers.filter(x => x._id !== id); },
  },
  OnlineTest: { deleteMany: async () => ({ deletedCount: db.deletedTests }) },
  OnlineTestResult: {},
  Result: {},
}));

const { default: adminRoutes } = await import('../../server/routes/adminRoutes.js');
const { toPercent } = await import('../../server/controllers/adminController.js');

const app = express();
app.use(express.json());
app.use('/api/admin', adminRoutes);

const token = (id, role) => `Bearer ${jwt.sign({ id, role }, process.env.JWT_SECRET)}`;
const admin = token(ADMIN_ID, 'admin');

beforeEach(() => {
  db.teachers = [
    { _id: TEACHER_ID, name: 'Ustoz', email: 'u@x.uz', role: 'teacher', plan: 'free', planStatus: 'pending', requestedPlan: 'premium' },
    { _id: OTHER_ADMIN_ID, name: 'Admin2', email: 'a@x.uz', role: 'admin' },
  ];
  db.deletedTests = 3;
});

describe('Admin ruxsatlari', () => {
  it('tokensiz — 401', async () => {
    expect((await request(app).get('/api/admin/overview')).status).toBe(401);
  });

  it('oddiy o\'qituvchi — 403', async () => {
    const res = await request(app).get('/api/admin/teachers').set('Authorization', token(TEACHER_ID, 'teacher'));
    expect(res.status).toBe(403);
  });
});

describe('POST /subscriptions/update-plan', () => {
  it('noto\'g\'ri tarif — 400 (zod)', async () => {
    const res = await request(app).post('/api/admin/subscriptions/update-plan').set('Authorization', admin)
      .send({ teacherId: TEACHER_ID, plan: 'gold' });
    expect(res.status).toBe(400);
  });

  it('noto\'g\'ri ID — 400 (avval 500 qaytarardi)', async () => {
    const res = await request(app).post('/api/admin/subscriptions/update-plan').set('Authorization', admin)
      .send({ teacherId: 'abc', plan: 'premium' });
    expect(res.status).toBe(400);
  });

  it('mavjud bo\'lmagan o\'qituvchi — 404', async () => {
    const res = await request(app).post('/api/admin/subscriptions/update-plan').set('Authorization', admin)
      .send({ teacherId: '64b0000000000000000000ff', plan: 'premium' });
    expect(res.status).toBe(404);
  });

  it('tasdiqlash: tarif, muddat va so\'rov tozalanadi', async () => {
    const before = Date.now();
    const res = await request(app).post('/api/admin/subscriptions/update-plan').set('Authorization', admin)
      .send({ teacherId: TEACHER_ID, plan: 'premium', durationDays: 90 });
    expect(res.status).toBe(200);
    const t = db.teachers[0];
    expect(t.plan).toBe('premium');
    expect(t.planStatus).toBe('active');
    expect(t.requestedPlan).toBeNull();
    const days = (t.planExpiresAt.getTime() - before) / 86400000;
    expect(Math.round(days)).toBe(90);
  });

  it('free tarif — muddat yo\'q', async () => {
    await request(app).post('/api/admin/subscriptions/update-plan').set('Authorization', admin)
      .send({ teacherId: TEACHER_ID, plan: 'free' });
    expect(db.teachers[0].planExpiresAt).toBeNull();
  });
});

describe('DELETE /teachers/:id', () => {
  it('o\'zini o\'chira olmaydi', async () => {
    const res = await request(app).delete(`/api/admin/teachers/${ADMIN_ID}`).set('Authorization', admin);
    expect(res.status).toBe(403);
  });

  it('boshqa adminni o\'chira olmaydi', async () => {
    const res = await request(app).delete(`/api/admin/teachers/${OTHER_ADMIN_ID}`).set('Authorization', admin);
    expect(res.status).toBe(403);
    expect(db.teachers).toHaveLength(2);
  });

  it('noto\'g\'ri ID — 400', async () => {
    const res = await request(app).delete('/api/admin/teachers/xyz').set('Authorization', admin);
    expect(res.status).toBe(400);
  });

  it('o\'qituvchini o\'chiradi va o\'chirilgan testlar sonini qaytaradi', async () => {
    const res = await request(app).delete(`/api/admin/teachers/${TEACHER_ID}`).set('Authorization', admin);
    expect(res.status).toBe(200);
    expect(res.body.deletedTests).toBe(3);
    expect(db.teachers.find(t => t._id === TEACHER_ID)).toBeUndefined();
  });
});

describe('toPercent', () => {
  it('onlayn natija: ball / maksimal ball (avval maksimal ball foiz deb ko\'rsatilardi)', () => {
    expect(toPercent({ score: 15, totalScore: 30 }, 'online')).toBe(50);
    expect(toPercent({ score: 0, totalScore: 0 }, 'online')).toBe(0);
  });

  it('diagnostika: totalScore allaqachon foiz', () => {
    expect(toPercent({ totalScore: 83.4 }, 'diagnostic')).toBe(83);
  });
});

