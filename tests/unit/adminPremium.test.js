/**
 * Admin (platforma egasi) doim Premium: tarif tekshiruvi, muddat tugashi,
 * /auth/me javobi va frontend yordamchisi. Oddiy o'qituvchilar mantig'i o'zgarmaydi.
 * MongoDB talab qilinmaydi — Teacher modeli mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const ADMIN = '64b0000000000000000000b1';
const FREE = '64b0000000000000000000b2';
const PAST = new Date('2020-01-01');

const teachers = {
  [ADMIN]: { _id: ADMIN, name: 'Admin', email: 'admin@example.com', role: 'admin', plan: 'free', planStatus: 'expired', planExpiresAt: PAST, requestedPlan: 'premium' },
  [FREE]: { _id: FREE, name: 'Oddiy', email: 'oddiy@example.com', role: 'teacher', plan: 'free', planStatus: 'active', planExpiresAt: null, requestedPlan: null },
};
const updateOne = vi.fn(async () => ({ modifiedCount: 0 }));

vi.mock('../../server/models/index.js', () => ({
  Teacher: {
    findById: id => ({ select: async () => (teachers[id] ? { ...teachers[id] } : null) }),
    updateOne: (...args) => updateOne(...args),
  },
}));

const { isAlwaysPremium, effectivePlan, withEffectivePlan } = await import('../../server/utils/planAccess.js');
const { checkPlanExpiry, authMiddleware } = await import('../../server/middleware/auth.js');
const { getMe } = await import('../../server/controllers/authController.js');
const { withAdminPremium, getPlanLimits } = await import('../../src/utils/planLimits.ts');

const token = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET);

describe('server/utils/planAccess', () => {
  it('admin har doim premium, bazadagi plan qanday bo\'lishidan qat\'i nazar', () => {
    expect(isAlwaysPremium({ role: 'admin' })).toBe(true);
    expect(effectivePlan({ role: 'admin', plan: 'free' })).toBe('premium');
    expect(effectivePlan({ role: 'admin', plan: 'standard' })).toBe('premium');
  });

  it('oddiy o\'qituvchi uchun bazadagi plan ishlatiladi', () => {
    expect(isAlwaysPremium({ role: 'teacher', plan: 'premium' })).toBe(false);
    expect(effectivePlan({ role: 'teacher', plan: 'standard' })).toBe('standard');
    expect(effectivePlan({ role: 'teacher' })).toBe('free');
    expect(effectivePlan(null)).toBe('free');
  });

  it('withEffectivePlan admin uchun muddatsiz faol premium qaytaradi', () => {
    const view = withEffectivePlan(teachers[ADMIN]);
    expect(view).toMatchObject({ plan: 'premium', planStatus: 'active', planExpiresAt: null, requestedPlan: null });
    expect(teachers[ADMIN].plan).toBe('free'); // asl obyekt o'zgarmaydi
  });

  it('withEffectivePlan oddiy o\'qituvchini o\'zgartirmaydi', () => {
    expect(withEffectivePlan(teachers[FREE])).toEqual(teachers[FREE]);
  });

  it('mongoose hujjatini toObject orqali o\'giradi', () => {
    const doc = { toObject: () => ({ role: 'admin', plan: 'free' }) };
    expect(withEffectivePlan(doc).plan).toBe('premium');
  });
});

describe('checkPlanExpiry', () => {
  beforeEach(() => updateOne.mockClear());

  it('admin hisobini muddat tugashi bo\'yicha free ga tushirmaydi', async () => {
    const next = vi.fn();
    await checkPlanExpiry({ teacherId: ADMIN }, {}, next);
    expect(next).toHaveBeenCalled();
    const [filter] = updateOne.mock.calls[0];
    expect(filter.role).toEqual({ $ne: 'admin' });
    expect(filter._id).toBe(ADMIN);
    expect(filter.planExpiresAt.$lt).toBeInstanceOf(Date);
  });
});

describe('GET /auth/me', () => {
  const app = express();
  app.get('/me', authMiddleware, getMe);

  it('admin uchun premium, faol va muddatsiz qaytadi', async () => {
    const res = await request(app).get('/me').set('Authorization', `Bearer ${token(ADMIN, 'admin')}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: 'admin', plan: 'premium', planStatus: 'active', planExpiresAt: null, requestedPlan: null });
  });

  it('oddiy o\'qituvchining tarifi o\'zgarmaydi', async () => {
    const res = await request(app).get('/me').set('Authorization', `Bearer ${token(FREE, 'teacher')}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: 'teacher', plan: 'free', planStatus: 'active' });
  });
});

describe('src/utils/planLimits withAdminPremium', () => {
  it('saqlangan eski admin holatini premium qiladi va barcha imkoniyatlarni ochadi', () => {
    const fixed = withAdminPremium({ role: 'admin', plan: 'free', planStatus: 'expired', planExpiresAt: '2020-01-01' });
    expect(fixed).toMatchObject({ plan: 'premium', planStatus: 'active', planExpiresAt: null });
    const limits = getPlanLimits(fixed.plan);
    expect(limits.allowExcelExport).toBe(true);
    expect(limits.maxDailyAiGenerations).toBe(Infinity);
  });

  it('oddiy o\'qituvchi va null o\'zgarishsiz qaytadi', () => {
    const t = { role: 'teacher', plan: 'standard', planStatus: 'active' };
    expect(withAdminPremium(t)).toBe(t);
    expect(withAdminPremium(null)).toBe(null);
  });
});
