import { test, expect, open, PAGES } from './fixtures';

/**
 * Vizual regressiya: asosiy sahifalarning ko'rinishi oldingi tasdiqlangan holat bilan solishtiriladi.
 * Asosiy rasmlar CI keshida saqlanadi (Linux), lokal Windows rasmlari repozitoriyga yozilmaydi.
 * Ataylab o'zgartirilgan dizaynni qabul qilish: Actions -> CI -> «Run workflow» -> update_visual.
 */
const VISUAL = new Set(['bosh-sahifa', 'oquvchi-kirishi', 'oqituvchi-kirishi', 'jonli-test', 'topilmadi', 'oqituvchi-paneli', 'test-oldi', 'natija']);

for (const [name, path, role] of PAGES.filter(([n]) => VISUAL.has(n))) {
  test(`ko'rinish: ${name}`, async ({ page }) => {
    await open(page, path, role);
    // Ro'yxatlar va sanoq animatsiyasi tugashini kutamiz
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: name !== 'bosh-sahifa' });
  });
}
