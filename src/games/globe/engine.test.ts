import { describe, it, expect } from 'vitest';
import { distanceKm, pointsFor, makeRound, PLACES, ROUNDS } from './engine';

const seeded = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

describe('globusda toping', () => {
  it('masofa: Toshkent — Moskva ~2790 km', () => {
    const d = distanceKm({ lat: 41.30, lon: 69.24 }, { lat: 55.76, lon: 37.62 });
    expect(d).toBeGreaterThan(2700);
    expect(d).toBeLessThan(2900);
  });

  it('ball: yaqin — 1000, uzoq — kam, pin yo\'q — 0', () => {
    expect(pointsFor(20)).toBe(1000);
    expect(pointsFor(1500)).toBeLessThan(500);
    expect(pointsFor(15000)).toBeLessThan(5);
    expect(pointsFor(null)).toBe(0);
  });

  it('har bir mavzu va darajada 10 ta joy bor', () => {
    for (const topic of ['capitals', 'nature', 'mixed'] as const) {
      for (const level of [1, 2, 3] as const) {
        const r = makeRound(topic, level, seeded(level));
        expect(r).toHaveLength(ROUNDS);
        expect(new Set(r.map(p => p.id)).size).toBe(ROUNDS);
      }
    }
  });

  it('koordinatalar to\'g\'ri oraliqda va idlar takrorlanmaydi', () => {
    expect(new Set(PLACES.map(p => p.id)).size).toBe(PLACES.length);
    for (const p of PLACES) {
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
  });
});
