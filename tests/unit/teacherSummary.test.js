import { describe, it, expect } from 'vitest';
import { summarizeResults } from '../../server/utils/teacherSummary.js';

const now = new Date(2026, 11, 11, 15, 0, 0);
const at = (daysAgo, hour = 10) => new Date(2026, 11, 11 - daysAgo, hour).toISOString();

describe("o'qituvchi paneli xulosasi", () => {
  it('bugun, 7 kun va o\'rtacha foizni hisoblaydi', () => {
    const s = summarizeResults([
      { testId: 'a', score: 8, totalScore: 10, createdAt: at(0) },   // bugun, 80%
      { testId: 'a', score: 6, totalScore: 10, createdAt: at(2) },   // 60%
      { testId: 'b', score: 1, totalScore: 2, createdAt: at(6) },    // 50%
      { testId: 'b', score: 2, totalScore: 2, createdAt: at(20) },   // 7 kundan eski
    ], now);
    expect(s.today).toBe(1);
    expect(s.week).toBe(3);
    expect(s.weekAvgPercent).toBe(63); // (80+60+50)/3
    expect(s.tests.a).toMatchObject({ count: 2, avgPercent: 70 });
    expect(s.tests.b).toMatchObject({ count: 2, avgPercent: 75 });
  });

  it("ballsiz yoki noto'g'ri yozuvlar foizni buzmaydi", () => {
    const s = summarizeResults([
      { testId: 'a', score: 5, totalScore: 0, createdAt: at(0) },
      { testId: 'a', score: 1, totalScore: 4, createdAt: 'yaroqsiz' },
    ], now);
    expect(s.today).toBe(1);
    expect(s.weekAvgPercent).toBeNull();
    expect(s.tests.a).toMatchObject({ count: 1, avgPercent: null });
  });

  it("natija bo'lmasa bo'sh xulosa", () => {
    expect(summarizeResults([], now)).toEqual({ today: 0, week: 0, weekAvgPercent: null, tests: {} });
  });
});
