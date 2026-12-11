import { describe, it, expect } from 'vitest';
import { isEquivalentFormula as eq } from './equivalence';
import { FORMULA_DATABASE as FORMULA_CHAIN_DATA } from '../../data/games/formulaChain';

const t = (s: string) => s.split(' ');

describe('formula tengligi', () => {
  it("aniq bir xil ketma-ketlik — to'g'ri", () => {
    for (const f of FORMULA_CHAIN_DATA) expect(eq(f.blocks, f.blocks), f.title).toBe(true);
  });

  it("ko'paytirish va qo'shishda tartib muhim emas", () => {
    expect(eq(t('F = a · m'), t('F = m · a'))).toBe(true);
    expect(eq(t('b² + a² = c²'), t('a² + b² = c²'))).toBe(true);
    expect(eq(t('D = b² - c · a · 4'), t('D = b² - 4 · a · c'))).toBe(true);
    expect(eq(t('P = ( b + a ) · 2'), t('P = 2 · ( a + b )'))).toBe(true);
    expect(eq(t('T · R · n = V · P'), t('P · V = n · R · T'))).toBe(true);
  });

  it("tomonlarni almashtirish mumkin (kimyodan tashqari)", () => {
    expect(eq(t('m · a = F'), t('F = m · a'))).toBe(true);
    expect(eq(t('2H₂O = O₂ + 2H₂'), t('2H₂ + O₂ = 2H₂O'), { allowSwap: false })).toBe(false);
    expect(eq(t('O₂ + 2H₂ = 2H₂O'), t('2H₂ + O₂ = 2H₂O'), { allowSwap: false })).toBe(true);
  });

  it("ayirish, bo'lish va noto'g'ri formulalar rad etiladi", () => {
    expect(eq(t('I = R / U'), t('I = U / R'))).toBe(false);
    expect(eq(t('D = 4 · a · c - b²'), t('D = b² - 4 · a · c'))).toBe(false);
    expect(eq(t('S = v = t ·'), t('S = v · t'))).toBe(false);
    expect(eq(t('E_k = ( m · v² ) / 2'), t('E_k = ( m · v² ) / 2'))).toBe(true);
    expect(eq(t('E_k = ( v² · m ) / 2'), t('E_k = ( m · v² ) / 2'))).toBe(true);
    expect(eq(t('E_k = 2 / ( m · v² )'), t('E_k = ( m · v² ) / 2'))).toBe(false);
    expect(eq(t('F = m'), t('F = m · a'))).toBe(false);
  });
});
