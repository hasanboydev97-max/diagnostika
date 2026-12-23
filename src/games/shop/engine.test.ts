import { describe, it, expect } from 'vitest';
import { LEVELS, bestChange, drawerFor, makeOrder, productById, som, starsFor } from './engine';
import { seededRandom } from '../../lib/gameRoom';

describe("do'koncha", () => {
  it("har darajada hisob to'g'ri, narxlar chegarada va qaytim kassadagi pul bilan yig'iladi", () => {
    for (const l of LEVELS) {
      const rng = seededRandom(l.level * 13);
      for (let i = 0; i < 800; i++) {
        const o = makeOrder(l.level, rng);
        expect(o.lines.length).toBeGreaterThanOrEqual(l.lines[0]);
        expect(o.lines.length).toBeLessThanOrEqual(l.lines[1]);
        expect(new Set(o.lines.map(x => x.product)).size).toBe(o.lines.length);
        expect(o.total).toBe(o.lines.reduce((s, x) => s + x.price * x.qty, 0));
        expect(o.total).toBeLessThanOrEqual(l.maxTotal);
        for (const x of o.lines) {
          expect(x.price % l.step).toBe(0);
          expect(x.price).toBeGreaterThanOrEqual(Math.min(productById(x.product).min, l.maxTotal));
        }
        expect(o.change).toBeGreaterThan(0);
        expect(o.paid - o.change).toBe(o.total);
        const best = bestChange(o.change);
        expect(best.reduce((a, b) => a + b, 0)).toBe(o.change);
        expect(best.every(m => drawerFor(o, l.level).includes(m))).toBe(true);
        expect(new Set(o.options).size).toBe(4);
        expect(o.options).toContain(o.total);
        expect(o.options.every(n => n > 0)).toBe(true);
      }
    }
  });

  it('yulduzlar va pul yozuvi', () => {
    expect([0, 1, 2, 3].map(starsFor)).toEqual([3, 2, 1, 0]);
    expect([500, 1000, 12500, 100000].map(som)).toEqual(['500', '1 000', '12 500', '100 000']);
  });
});
