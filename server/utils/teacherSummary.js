/**
 * O'qituvchi paneli uchun xulosa: bugun va oxirgi 7 kunda nechta natija, o'rtacha foiz,
 * har bir test bo'yicha ishtirokchilar soni va o'rtacha natija.
 * rows: [{ testId, score, totalScore, createdAt }]
 */
const DAY = 24 * 3600 * 1000;

const percentOf = r => (r.totalScore > 0 ? (Number(r.score) || 0) / r.totalScore * 100 : null);

export function summarizeResults(rows, now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekAgo = now.getTime() - 7 * DAY;
  let today = 0, week = 0, weekPctSum = 0, weekPctN = 0;
  const perTest = {};

  for (const r of rows) {
    const t = new Date(r.createdAt).getTime();
    if (Number.isNaN(t)) continue;
    const pct = percentOf(r);
    if (t >= startOfToday) today++;
    if (t >= weekAgo) {
      week++;
      if (pct !== null) { weekPctSum += pct; weekPctN++; }
    }
    const k = String(r.testId);
    const s = perTest[k] || (perTest[k] = { count: 0, pctSum: 0, pctN: 0, lastAt: 0 });
    s.count++;
    if (pct !== null) { s.pctSum += pct; s.pctN++; }
    if (t > s.lastAt) s.lastAt = t;
  }

  const tests = {};
  for (const [k, s] of Object.entries(perTest)) {
    tests[k] = {
      count: s.count,
      avgPercent: s.pctN ? Math.round(s.pctSum / s.pctN) : null,
      lastAt: s.lastAt ? new Date(s.lastAt).toISOString() : null,
    };
  }

  return {
    today,
    week,
    weekAvgPercent: weekPctN ? Math.round(weekPctSum / weekPctN) : null,
    tests,
  };
}
