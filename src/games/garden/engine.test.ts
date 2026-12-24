import { describe, expect, it } from 'vitest';
import { LEVELS, PLANTS, choosePlants, makeDay, moistureAfter, problemsOf, starsFor, type Plot } from './engine';

const rngOf = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const plot = (p: Partial<Plot>): Plot => ({ moisture: 55, shade: false, weeds: 0, bug: null, ...p });

describe("Bog'bon", () => {
  it('har bir kunni yechish mumkin', () => {
    for (const l of LEVELS) for (let s = 1; s <= 400; s++) {
      const rng = rngOf(s * 7919);
      const kinds = choosePlants(l.level, rng);
      const day = makeDay(l.level, kinds, rng);
      kinds.forEach((k, i) => {
        const start = day.plots[i];
        // Faqat suv qo'shish mumkin; o'yindagi mavjud vositalar bilan yechim topiladi
        let ok = false;
        for (const shade of l.shade ? [false, true] : [false])
          for (let m = start.moisture; m <= 100 && !ok; m++) ok = problemsOf(k, plot({ moisture: m, shade }), day.weather).length === 0;
        expect(ok, `${l.level} ${k} ${day.weather} ${start.moisture}`).toBe(true);
      });
    }
  });

  it('oxirgi bosqichda uch xil o\'simlik, bittasi soya sevadi', () => {
    for (let s = 1; s < 100; s++) {
      const kinds = choosePlants(5, rngOf(s * 31));
      expect(new Set(kinds).size).toBe(3);
      expect(kinds.filter(k => PLANTS[k].light === 'soya')).toHaveLength(1);
    }
  });

  it("ob-havo namlikni o'zgartiradi, soyabon esa to'sadi", () => {
    expect(moistureAfter(20, false, 'yomgir')).toBe(50);
    expect(moistureAfter(20, true, 'yomgir')).toBe(20);
    expect(moistureAfter(60, false, 'jazirama')).toBe(35);
    expect(moistureAfter(60, true, 'jazirama')).toBe(50);
    expect(moistureAfter(10, false, 'jazirama')).toBe(0);
  });

  it('parvarishdagi xatolarni topadi', () => {
    expect(problemsOf('lola', plot({}), 'quyosh')).toEqual([]);
    expect(problemsOf('lola', plot({ moisture: 10 }), 'quyosh')).toEqual(['dry']);
    expect(problemsOf('kaktus', plot({}), 'bulut')).toEqual(['wet']);
    expect(problemsOf('binafsha', plot({}), 'quyosh')).toEqual(['burn']);
    expect(problemsOf('binafsha', plot({}), 'bulut')).toEqual([]);
    expect(problemsOf('lola', plot({ shade: true }), 'quyosh')).toEqual(['dark']);
    expect(problemsOf('lola', plot({ weeds: 1, bug: 'qurt' }), 'bulut')).toEqual(['weeds', 'pest']);
  });

  it('xonqizi foydali: u zarar keltirmaydi', () => expect(problemsOf('lola', plot({ bug: 'xonqizi' }), 'quyosh')).toEqual([]));
  it('yulduzlar', () => expect([0, 1, 2, 3].map(starsFor)).toEqual([3, 2, 1, 0]));
});
