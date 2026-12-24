import { test, expect, open, PAGES } from './fixtures';
import { findLayoutIssues } from './layout';

/**
 * Telefon joylashuvi: matn qutisidan toshmasin, tugma ustiga chiqmasin, sahifa gorizontal aylanmasin.
 * Eng tor keng tarqalgan ekran (320px) va odatiy telefon (375px) da tekshiriladi.
 */
const GAME_SCREENS: [string, string][] = [
  ['math-ninja', '/games/math-ninja'], ['english-words', '/games/english-words'], ['russian-words', '/games/russian-words'],
  ['formula-chain', '/games/formula-chain'], ['mistake-inspector', '/games/mistake-inspector'], ['match-master', '/games/match-master'],
  ['word-blast', '/games/word-blast'], ['global-trivia', '/games/global-trivia'], ['flag-quiz', '/games/flag-quiz'],
  ['spelling-bee', '/games/spelling-bee'], ['chess-puzzle', '/games/chess-puzzle'], ['shashka', '/games/shashka'],
  ['arqon-tortish', '/games/arqon-tortish'], ['dokoncha', '/games/dokoncha'], ['bogbon', '/games/bogbon'],
];

const SCREENS: [string, string, 'guest' | 'teacher' | 'player'][] = [
  ...PAGES,
  ...GAME_SCREENS.map(([n, p]) => [n, p, 'player'] as [string, string, 'player']),
];

test.describe('telefon joylashuvi', () => {
  test.skip(({ isMobile }) => !isMobile, 'faqat telefon loyihasida');

  for (const width of [320, 375]) {
    for (const [name, path, role] of SCREENS) {
      test(`${width}px: ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 });
        await open(page, path, role);
        const issues = await findLayoutIssues(page);
        expect(issues, issues.map(i => `${i.type}: ${i.where} — ${i.detail}`).join('\n')).toEqual([]);
      });
    }
  }
});
