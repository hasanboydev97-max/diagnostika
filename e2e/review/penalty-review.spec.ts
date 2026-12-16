import fs from 'node:fs';
import path from 'node:path';
import { test, open } from '../fixtures';
import { findLayoutIssues } from '../layout';

/** Penalti o'yinini qo'lda ko'rib chiqish: start, nishon, gol, ushlangan zarba (REVIEW=1) */
const OUT = process.env.REVIEW_DIR || 'test-results/review';

const solve = (text: string): number | null => {
  let m;
  if ((m = text.match(/^(\d+) \+ (\d+) = \?$/))) return +m[1] + +m[2];
  if ((m = text.match(/^(\d+) − (\d+) = \?$/))) return +m[1] - +m[2];
  if ((m = text.match(/^(\d+) × (\d+) = \?$/))) return +m[1] * +m[2];
  return null;
};

test.use({ reducedMotion: 'no-preference' });

test('penalti: to\'liq oqim', async ({ page }, info) => {
  test.setTimeout(120_000);
  const dir = path.join(OUT, info.project.name);
  fs.mkdirSync(dir, { recursive: true });
  const shot = (n: string) => page.screenshot({ path: path.join(dir, `${n}.png`) });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await open(page, '/games/penalty', 'player', { freezeClock: false });
  await page.waitForTimeout(1500);
  const webgl = await page.evaluate(() => !!document.querySelector('canvas'));
  await shot('1-start');
  fs.writeFileSync(path.join(dir, 'layout-start.json'), JSON.stringify(await findLayoutIssues(page), null, 1));

  await page.getByRole('button', { name: 'Zarbalarni boshlash' }).click();
  await page.waitForTimeout(800);
  await shot('2-aim');
  fs.writeFileSync(path.join(dir, 'layout-aim.json'), JSON.stringify(await findLayoutIssues(page), null, 1));

  // To'g'ri javob
  const q1 = (await page.locator('h2').first().innerText()).trim();
  const ans = solve(q1);
  const buttons = page.getByRole('group', { name: /Javobni tanlang/ }).getByRole('button');
  let right = 0;
  for (let i = 0; i < 4; i++) if ((await buttons.nth(i).getAttribute('aria-label'))?.endsWith(`: ${ans}`)) right = i;
  await buttons.nth(right).click();
  await page.waitForTimeout(450);
  await shot('3-kick-mid');
  await page.waitForTimeout(900);
  await shot('4-goal');
  const status1 = await page.getByRole('status').innerText().catch(() => '');

  // Keyingi zarbada ataylab noto'g'ri
  await page.waitForTimeout(1600);
  const q2 = (await page.locator('h2').first().innerText()).trim();
  const ans2 = solve(q2);
  let wrong = 0;
  for (let i = 0; i < 4; i++) if (!(await buttons.nth(i).getAttribute('aria-label'))?.endsWith(`: ${ans2}`)) { wrong = i; break; }
  await buttons.nth(wrong).click();
  await page.waitForTimeout(1500);
  await shot('5-save');
  const status2 = await page.getByRole('status').innerText().catch(() => '');
  const hud = await page.locator('ol').first().getAttribute('aria-label');

  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify({ webgl, q1, ans, status1, q2, status2, hud, errors }, null, 1));
});
