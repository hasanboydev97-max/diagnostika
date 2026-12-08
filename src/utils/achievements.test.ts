import { describe, it, expect } from 'vitest';
import { computeAchievements } from './achievements';

const day = (n: number) => new Date(2026, 0, 1 + n).toISOString();
const earned = (list: ReturnType<typeof computeAchievements>) => list.filter(a => a.earned).map(a => a.id);

describe('computeAchievements', () => {
  it("natija bo'lmasa hech qaysi nishon olinmaydi", () => {
    expect(earned(computeAchievements([]))).toEqual([]);
  });

  it('birinchi test va a\'lo natija', () => {
    expect(earned(computeAchievements([{ percent: 92, createdAt: day(0) }]))).toEqual(['first', 'excellent']);
  });

  it('seriya, o\'sish va faol hafta', () => {
    const r = [40, 50, 45, 75, 80, 100].map((p, i) => ({ percent: p, createdAt: day(i) }));
    const ids = earned(computeAchievements(r));
    expect(ids).toEqual(expect.arrayContaining(['first', 'five', 'excellent', 'perfect', 'streak', 'growth', 'week']));
    expect(ids).not.toContain('ten');
  });

  it("seriya 70% dan past natija bilan uziladi", () => {
    const r = [80, 90, 50, 80, 85].map((p, i) => ({ percent: p, createdAt: day(i * 10) }));
    const ids = earned(computeAchievements(r));
    expect(ids).not.toContain('streak');
    expect(ids).not.toContain('week');
  });
});
