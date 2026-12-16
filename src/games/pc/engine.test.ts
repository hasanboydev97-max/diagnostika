import { describe, it, expect } from 'vitest';
import { STEPS, SLOT_NAMES, nameOptions, starsFor, MAX_POINTS, ACTION_POINTS } from './engine';

const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

describe("kompyuterni yig'ish", () => {
  it("har bir qism uchun 4 ta har xil variant, ichida to'g'ri nom bor", () => {
    for (const step of STEPS) {
      for (let s = 1; s < 20; s++) {
        const opts = nameOptions(step, seeded(s));
        expect(opts).toHaveLength(4);
        expect(new Set(opts).size).toBe(4);
        expect(opts).toContain(step.name);
      }
    }
  });

  it("protsessor sovutgichdan oldin, har bir qismning uyasi bor", () => {
    const ids = STEPS.map(s => s.id);
    expect(ids.indexOf('cpu')).toBeLessThan(ids.indexOf('cooler'));
    for (const s of STEPS) expect(SLOT_NAMES[s.slot]).toBeTruthy();
  });

  it('ball va yulduzlar', () => {
    expect(MAX_POINTS).toBe(STEPS.length * 2 * ACTION_POINTS);
    expect(starsFor(0)).toBe(3);
    expect(starsFor(3)).toBe(2);
    expect(starsFor(10)).toBe(0);
  });
});
