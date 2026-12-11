import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, PAGES } from './fixtures';

/**
 * Kirish imkoniyati: WCAG 2.2 AA bo'yicha jiddiy va kritik xatolar bo'lmasligi shart.
 * Har bir sahifa telefon va kompyuter o'lchamida tekshiriladi.
 */
for (const [name, path, role] of PAGES) {
  test(`a11y: ${name}`, async ({ page }) => {
    await open(page, path, role);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const serious = violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
    const report = serious.map(v => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 4).map(n => `${n.target.join(' ')} — ${(n.failureSummary || '').split('\n').slice(1).join(' ').slice(0, 160)}`).join('\n  ')}`).join('\n');
    expect(serious, report).toEqual([]);
  });
}

test('klaviatura: bosh sahifadagi asosiy harakatlar Tab bilan ochiladi', async ({ page }) => {
  await open(page, '/');
  const reached: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    reached.push(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText?.trim() || ''));
  }
  expect(reached.join(' | ')).toContain("O'qituvchi sifatida kirish");
  expect(reached.join(' | ')).toContain("Natijamni ko'rish");
});
