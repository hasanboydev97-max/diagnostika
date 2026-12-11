import fs from 'node:fs';
import path from 'node:path';
import { test, open } from '../fixtures';
import { findLayoutIssues } from '../layout';

/**
 * Qo'lda ko'rib chiqish uchun: barcha sahifalarning 375px to'liq skrinshoti va joylashuv xatolari ro'yxati.
 * Ishga tushirish: REVIEW_DIR=<papka> npx playwright test e2e/review --project=mobile
 * (CI da ishlamaydi — playwright.config.ts dagi testIgnore)
 */
const OUT = process.env.REVIEW_DIR || 'test-results/review';

type Step = (page: import('@playwright/test').Page) => Promise<void>;
const click = (text: RegExp | string): Step => async page => {
  await page.getByRole('button', { name: text }).first().click();
  await page.waitForTimeout(900);
};

const SCREENS: [string, string, 'guest' | 'teacher' | 'player', Step?][] = [
  ['01-bosh', '/', 'guest'],
  ['02-oquvchi-kirish', '/login', 'guest'],
  ['03-oqituvchi-kirish', '/teacher/login', 'guest'],
  ['04-jonli', '/live', 'guest'],
  ['05-duel', '/duel', 'guest'],
  ['06-oyin-kirish', '/games/join', 'guest'],
  ['07-mashq', '/online-tests/practice', 'guest'],
  ['08-404', '/yoq', 'guest'],
  ['09-test-oldi', '/online-tests/take/64b0000000000000000000aa', 'guest'],
  ['10-test-savol', '/online-tests/take/64b0000000000000000000aa', 'guest', async page => {
    await page.getByPlaceholder(/Masalan/).fill('Ali Valiyev');
    await page.getByRole('button', { name: /Yolg'iz/ }).click();
    await page.waitForTimeout(1200);
  }],
  ['11-natija', '/online-tests/results/r1', 'guest'],
  ['12-oquvchi-natijalari', '/student-dashboard/Ali%20Valiyev', 'guest'],
  ['13-panel', '/online-tests', 'teacher'],
  ['14-test-yaratish', '/online-tests/create', 'teacher'],
  ['15-test-tafsilot', '/online-tests/details/64b000000000000000000000', 'teacher'],
  ['16-sinflar', '/games/classes', 'teacher'],
  ['17-kontent', '/games/content', 'teacher'],
  ['18-xarita', '/games', 'player'],
  ['19-xarita-bosqich', '/games', 'player', async page => { await page.getByRole('button', { name: /1-bosqich/ }).click(); await page.waitForTimeout(900); }],
  ['20-barcha-oyinlar', '/games', 'player', click(/Barcha O'yinlar/)],
  ['21-math-ninja', '/games/math-ninja', 'player'],
  ['22-math-ninja-oyin', '/games/math-ninja', 'player', click(/O'ynash/i)],
  ['23-english', '/games/english-words', 'player'],
  ['24-english-oyin', '/games/english-words', 'player', click(/BOSHLASH/i)],
  ['25-russian', '/games/russian-words', 'player'],
  ['26-formula', '/games/formula-chain', 'player'],
  ['27-formula-oyin', '/games/formula-chain', 'player', click(/BOSHLASH/i)],
  ['28-mistake', '/games/mistake-inspector', 'player'],
  ['29-mistake-oyin', '/games/mistake-inspector', 'player', click(/BOSHLASH/i)],
  ['30-match', '/games/match-master', 'player'],
  ['31-match-oyin', '/games/match-master', 'player', click(/BOSHLASH/i)],
  ['32-wordblast', '/games/word-blast', 'player'],
  ['33-wordblast-oyin', '/games/word-blast', 'player', click(/BOSHLASH/i)],
  ['34-trivia', '/games/global-trivia', 'player'],
  ['35-trivia-oyin', '/games/global-trivia', 'player', click(/O'ynash/i)],
  ['36-flag', '/games/flag-quiz', 'player'],
  ['37-flag-oyin', '/games/flag-quiz', 'player', click(/O'ynash/i)],
  ['38-spelling', '/games/spelling-bee', 'player'],
  ['39-spelling-oyin', '/games/spelling-bee', 'player', click(/O'ynash/i)],
  ['40-chess', '/games/chess-puzzle', 'player'],
  ['41-shashka', '/games/shashka', 'player'],
  ['42-shashka-oyin', '/games/shashka', 'player', click(/O'ynash/i)],
];

test.describe.configure({ mode: 'parallel' });
if (process.env.REVIEW_WIDTH) test.use({ viewport: { width: Number(process.env.REVIEW_WIDTH), height: 700 } });

for (const [name, url, role, step] of SCREENS) {
  test(`ko'rib chiqish: ${name}`, async ({ page }) => {
    await open(page, url, role);
    if (step) await step(page).catch(e => fs.appendFileSync(path.join(OUT, '_errors.txt'), `${name}: ${e.message.split('\n')[0]}\n`));
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    const issues = await findLayoutIssues(page);
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(issues, null, 1));
  });
}
