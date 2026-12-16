import { describe, it, expect } from 'vitest';
import { makeMathQuestion, makeRound, keeperDive, goalPoints, starsFor, KICKS, CORNERS, type Level } from './engine';

// Takrorlanadigan tasodif
const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const evalMath = (text: string): number | null => {
  let m;
  if ((m = text.match(/^(\d+) \+ (\d+) = \?$/))) return +m[1] + +m[2];
  if ((m = text.match(/^(\d+) − (\d+) = \?$/))) return +m[1] - +m[2];
  if ((m = text.match(/^(\d+) × (\d+) = \?$/))) return +m[1] * +m[2];
  if ((m = text.match(/^(\d+) : (\d+) = \?$/))) return +m[1] / +m[2];
  if ((m = text.match(/^(\d+) ning (\d+)% i nechaga teng\?$/))) return (+m[1] * +m[2]) / 100;
  if ((m = text.match(/^x \+ (\d+) = (\d+)\. x = \?$/))) return +m[2] - +m[1];
  if ((m = text.match(/^(\d+)² = \?$/))) return Number(m[1]) ** 2;
  if ((m = text.match(/^(\d+)x \+ (\d+) = (\d+)\. x = \?$/))) return (+m[3] - +m[2]) / +m[1];
  if ((m = text.match(/^√(\d+) = \?$/))) return Math.sqrt(+m[1]);
  return null;
};

describe('penalti: savollar', () => {
  it("matematika: javob to'g'ri hisoblangan, 4 ta turli variant, to'g'risi aytilgan burchakda", () => {
    const rnd = seeded(7);
    for (const level of [1, 2, 3] as Level[]) {
      for (let i = 0; i < 200; i++) {
        const q = makeMathQuestion(level, rnd);
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(CORNERS).toContain(q.answer);
        expect(Number(q.options[q.answer])).toBe(evalMath(q.text));
        expect(Number.isInteger(Number(q.options[q.answer]))).toBe(true);
      }
    }
  });

  it("har bir mavzuda 10 ta zarba uchun 10 ta yaroqli savol", () => {
    for (const topic of ['math', 'science', 'geography', 'history', 'general'] as const) {
      const round = makeRound(topic, 2, seeded(3));
      expect(round).toHaveLength(KICKS);
      for (const q of round) {
        expect(q.options).toHaveLength(4);
        expect(q.options[q.answer]).toBeTruthy();
      }
    }
  });
});

describe('penalti: darvozabon va ball', () => {
  it("to'g'ri javobda darvozabon hech qachon zarba burchagiga sakramaydi (gol)", () => {
    const rnd = seeded(11);
    for (const c of CORNERS) for (let i = 0; i < 50; i++) expect(keeperDive(c, true, rnd)).not.toBe(c);
  });
  it("noto'g'ri javobda darvozabon aynan zarba burchagiga sakraydi (ushlaydi)", () => {
    for (const c of CORNERS) expect(keeperDive(c, false)).toBe(c);
    expect(keeperDive(null, false)).toBe('center');
  });
  it('ball formulasi va yulduzlar', () => {
    expect(goalPoints(0)).toBe(100);
    expect(goalPoints(3)).toBe(160);
    // 10 ta ketma-ket gol = server maksimumi (base 100, step 20, 10 zarba)
    expect(Array.from({ length: 10 }, (_, i) => goalPoints(i)).reduce((a, b) => a + b)).toBe(1900);
    expect([10, 9, 8, 7, 6, 5, 4].map(starsFor)).toEqual([3, 3, 2, 2, 1, 1, 0]);
  });
});
