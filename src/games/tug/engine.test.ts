import { describe, it, expect } from 'vitest';
import { LEVELS, WIN_LEAD, botDelay, makeQuestion, outcome, starsFor } from './engine';
import { seededRandom } from '../../lib/gameRoom';

const solve = (text: string) => {
  const [a, op, b] = text.split(' ');
  const [x, y] = [Number(a), Number(b)];
  return op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y;
};

describe('arqon tortish', () => {
  it("har darajada misol to'g'ri, 4 ta har xil javob bor va sonlar chegarada", () => {
    for (const l of LEVELS) {
      const rng = seededRandom(l.level);
      let prev: string | undefined;
      for (let i = 0; i < 500; i++) {
        const q = makeQuestion(l.level, rng, prev);
        expect(solve(q.text)).toBe(q.answer);
        expect(q.text).not.toBe(prev);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options).toContain(q.answer);
        expect(q.options.every(o => Number.isInteger(o) && o >= 0)).toBe(true);
        expect(q.answer).toBeGreaterThan(0);
        expect(q.answer).toBeLessThanOrEqual(l.max);
        prev = q.text;
      }
    }
  });

  it("bir xil seed — ikkala o'yinchiga bir xil misollar", () => {
    const a = seededRandom(7); const b = seededRandom(7);
    for (let i = 0; i < 20; i++) expect(makeQuestion(5, a)).toEqual(makeQuestion(5, b));
  });

  it("g'olib: yetarli farq yoki vaqt tugaganda oldinda turgan", () => {
    expect(outcome([WIN_LEAD, 0], false)).toBe(0);
    expect(outcome([2, 2 + WIN_LEAD], false)).toBe(1);
    expect(outcome([WIN_LEAD, 1], false)).toBeNull();
    expect(outcome([3, 2], true)).toBe(0);
    expect(outcome([1, 2], true)).toBe(1);
    expect(outcome([4, 4], true)).toBe('draw');
  });

  it('kompyuter tezligi va yulduzlar', () => {
    expect(botDelay(1, () => 0)).toBeLessThan(botDelay(1, () => 0.99));
    expect([starsFor(false, 0), starsFor(true, 1), starsFor(true, 3), starsFor(true, 9)]).toEqual([0, 3, 2, 1]);
  });
});
