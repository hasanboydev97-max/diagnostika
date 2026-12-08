/**
 * O'quvchi yutuqlari (nishonlar) — natijalar tarixidan hisoblanadi, serverda saqlanmaydi.
 * `percent` — har bir test natijasi foizda (0–100), `createdAt` — topshirilgan vaqt.
 */
export interface AchievementInput {
  percent: number;
  createdAt: string | number | Date;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  emoji: string;
  earned: boolean;
  progress?: string;
}

export function computeAchievements(results: AchievementInput[]): Achievement[] {
  const sorted = [...results]
    .filter(r => Number.isFinite(r.percent))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const count = sorted.length;
  const scores = sorted.map(r => r.percent);
  const best = count ? Math.max(...scores) : 0;

  // Ketma-ket 70%+ natijalar (eng uzun seriya)
  let streak = 0;
  let bestStreak = 0;
  for (const s of scores) {
    streak = s >= 70 ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }

  // O'sish: oxirgi 3 ta natija o'rtachasi birinchi 3 tadan kamida 15 foiz yuqori
  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const growth = count >= 4 ? avg(scores.slice(-3)) - avg(scores.slice(0, 3)) : 0;

  // Faol hafta: 7 kun ichida 3 ta test
  let activeWeek = false;
  for (let i = 0; i + 2 < count; i++) {
    const span = new Date(sorted[i + 2].createdAt).getTime() - new Date(sorted[i].createdAt).getTime();
    if (span <= 7 * 24 * 60 * 60 * 1000) { activeWeek = true; break; }
  }

  return [
    { id: 'first', emoji: '🚀', title: 'Birinchi qadam', description: 'Birinchi testni topshirdi', earned: count >= 1 },
    { id: 'five', emoji: '📚', title: 'Faol o\'quvchi', description: '5 ta test topshirdi', earned: count >= 5, progress: `${Math.min(count, 5)}/5` },
    { id: 'ten', emoji: '🏅', title: 'Tajribali', description: '10 ta test topshirdi', earned: count >= 10, progress: `${Math.min(count, 10)}/10` },
    { id: 'excellent', emoji: '⭐', title: 'A\'lochi', description: 'Testdan 90% va undan yuqori natija', earned: best >= 90 },
    { id: 'perfect', emoji: '💯', title: 'Mukammal', description: 'Testni 100% bilan topshirdi', earned: best >= 100 },
    { id: 'streak', emoji: '🔥', title: 'Barqaror', description: 'Ketma-ket 3 ta testda 70%+', earned: bestStreak >= 3, progress: `${Math.min(bestStreak, 3)}/3` },
    { id: 'growth', emoji: '📈', title: 'O\'sish', description: 'Natijalar 15% ga oshdi', earned: growth >= 15 },
    { id: 'week', emoji: '⚡', title: 'Faol hafta', description: 'Bir hafta ichida 3 ta test', earned: activeWeek },
  ];
}
