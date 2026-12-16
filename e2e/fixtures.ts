import { test as base, type Page } from '@playwright/test';

/**
 * Barqaror sinov muhiti: backend so'rovlari soxta javoblar bilan almashtiriladi, vaqt va ma'lumot o'zgarmas.
 * Shu tufayli testlar serverga, internetdagi ma'lumotga va bugungi sanaga bog'liq emas.
 */
export const FIXED_NOW = new Date('2026-12-11T10:00:00+05:00').getTime();

const teacher = { id: 't1', name: 'Dilnoza Karimova', email: 'demo@mail.uz', plan: 'premium', role: 'teacher', schoolName: '12-maktab' };
const subjects = ['Matematika', 'Fizika', 'Ingliz tili', 'Kimyo'];
const tests = subjects.map((s, i) => ({
  id: `64b00000000000000000000${i}`,
  title: [`7-sinf ${s} choraklik nazorat`, `${s}: kasrlar va foizlar`, `${s} bo'yicha diagnostika testi`][i % 3],
  subject: s,
  questions: Array.from({ length: 10 + i * 3 }, () => ({})),
  createdAt: new Date(FIXED_NOW - i * 3 * 86400000).toISOString(),
  isDiagnostic: i % 2 === 0,
}));
const summary = { today: 4, week: 31, weekAvgPercent: 68, tests: { [tests[0].id]: { count: 12, avgPercent: 74, lastAt: null } } };
const takeTest = {
  id: '64b0000000000000000000aa', title: '7-sinf Matematika choraklik nazorat', subject: 'Matematika', durationMinutes: 40,
  questions: [
    { questionText: "To'g'ri to'rtburchakning tomonlari 5 sm va 8 sm. Yuzini toping.", options: ['13 sm²', '26 sm²', '40 sm²', '80 sm²'] },
    { questionText: "Agar x + 7 = 15 bo'lsa, x ni toping.", options: ['6', '8', '22', '7'] },
  ],
};
const result = {
  id: 'r1', testId: takeTest.id, studentName: 'Ali Valiyev', testTitle: takeTest.title, score: 8, totalScore: 10,
  answers: {}, questions: [], createdAt: new Date(FIXED_NOW).toISOString(),
};
const directory = { classes: [
  { id: '64b0000000000000000000c1', name: '7-A', teacherName: 'Dilnoza Karimova', schoolName: '12-maktab' },
  { id: '64b0000000000000000000c2', name: '7-B', teacherName: 'Dilnoza Karimova', schoolName: '12-maktab' },
] };

export async function mockApi(page: Page) {
  await page.route(/\/api\//, async route => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(/^.*\/api/, '');
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (p === '/auth/me') return json(teacher);
    if (p === '/online-tests/summary') return json(summary);
    if (p === '/online-tests') return json(tests);
    if (p === `/online-tests/${takeTest.id}`) return json(takeTest);
    if (p === '/online-test-results/r1' || p === '/results/r1') return json(result);
    if (p.startsWith('/games/classes/directory')) return json(directory);
    if (p.startsWith('/games/content/')) return json({ items: [] });
    if (p.startsWith('/games/leaderboard')) return json([]);
    return json({});
  });
  // Tashqi API (chess.com va h.k.) — tarmoqqa bog'liq bo'lmasin
  await page.route(/api\.chess\.com|restcountries|dictionaryapi/, route => route.fulfill({ status: 503, body: '' }));
}

export async function stableClock(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
}

type Role = 'guest' | 'teacher' | 'player';

export async function seedStorage(page: Page, role: Role) {
  await page.addInitScript(([r, t]) => {
    sessionStorage.setItem('has_loaded_hb', '1'); // birinchi ochilishdagi yuklanish ekranisiz
    localStorage.setItem('hb_lang', 'uz');
    if (r === 'teacher') {
      localStorage.setItem('teacher_token', 'demo');
      localStorage.setItem('teacher_data', JSON.stringify(t));
    }
    if (r === 'player') localStorage.setItem('hb_game_player', 'Ali Valiyev');
  }, [role, teacher] as const);
}

/** Sahifani ochib, shriftlar va asosiy kontent tayyor bo'lishini kutadi */
export async function open(page: Page, path: string, role: Role = 'guest', opts: { freezeClock?: boolean } = {}) {
  await mockApi(page);
  if (opts.freezeClock !== false) await stableClock(page);
  await seedStorage(page, role);
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  // Ekranga kirganda paydo bo'ladigan bloklar (whileInView) ham ishga tushsin: sahifani oxirigacha aylantirib chiqamiz
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await settleAnimations(page);
}

/**
 * Paydo bo'lish animatsiyalari tugashini kutadi (aks holda sekin CI da yarim shaffof element tekshiriladi).
 * Cheksiz aylanadigan spinner kabi animatsiyalar hisobga olinmaydi.
 */
export async function settleAnimations(page: Page) {
  await page
    .waitForFunction(
      () => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity).length === 0,
      null,
      { timeout: 8000, polling: 100 },
    )
    .catch(() => {});
  await page.waitForTimeout(200);
}

export const test = base;
export { expect } from '@playwright/test';

/** Tekshiriladigan sahifalar: [nomi, manzil, rol] */
export const PAGES: [string, string, Role][] = [
  ['bosh-sahifa', '/', 'guest'],
  ['oquvchi-kirishi', '/login', 'guest'],
  ['oqituvchi-kirishi', '/teacher/login', 'guest'],
  ['jonli-test', '/live', 'guest'],
  ['duel', '/duel', 'guest'],
  ['oyinlarga-kirish', '/games/join', 'guest'],
  ['mashq-bosh', '/online-tests/practice', 'guest'],
  ['topilmadi', '/bu-sahifa-yoq', 'guest'],
  ['oqituvchi-paneli', '/online-tests', 'teacher'],
  ['test-yaratish', '/online-tests/create', 'teacher'],
  ['test-oldi', `/online-tests/take/${takeTest.id}`, 'guest'],
  ['natija', '/online-tests/results/r1', 'guest'],
  ['oyinlar', '/games', 'player'],
  ['penalti', '/games/penalty', 'player'],
  ['globus', '/games/globe-pin', 'player'],
  ['kompyuter-yigish', '/games/pc-build', 'player'],
];
