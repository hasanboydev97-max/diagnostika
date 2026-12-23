import { describe, it, expect, vi } from 'vitest';
import { applyResult, loadProgress, starsFromScore, streakDays, STAGES, SECTIONS, type Progress } from './journey';
import { GAMES } from '../components/games/ui/gameCatalog';

const p = (unlocked: number, stars: Record<number, number> = {}): Progress => ({ unlocked, stars });

describe("o'quv yo'li", () => {
  it("har bir o'yin yo'lda bir marta, bo'limlar mavjud", () => {
    const ids = STAGES.map(s => s.gameId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GAMES) expect(ids).toContain(g.id);
    for (const s of STAGES) expect(SECTIONS.some(x => x.id === s.section)).toBe(true);
    STAGES.forEach((s, i) => expect(s.id).toBe(i + 1));
  });

  it('yutilgan joriy bosqich keyingisini ochadi', () => {
    const r = applyResult(p(3), STAGES[2], 2);
    expect(r.unlockedNext).toBe(true);
    expect(r.progress.unlocked).toBe(4);
    expect(r.progress.stars[3]).toBe(2);
  });

  it("yiqilgan bosqich hech narsa ochmaydi va yulduz yozmaydi", () => {
    const r = applyResult(p(3), STAGES[2], 0);
    expect(r.unlockedNext).toBe(false);
    expect(r.progress.unlocked).toBe(3);
    expect(r.progress.stars[3]).toBeUndefined();
  });

  it("eski bosqichni qayta o'ynash eng yaxshi yulduzni saqlaydi, yo'lni orqaga surmaydi", () => {
    const r = applyResult(p(6, { 2: 3 }), STAGES[1], 1);
    expect(r.progress.stars[2]).toBe(3);
    expect(r.progress.unlocked).toBe(6);
    expect(r.unlockedNext).toBe(false);
  });

  it('oxirgi bosqichdan keyin chegaradan chiqmaydi', () => {
    const last = STAGES[STAGES.length - 1];
    expect(applyResult(p(last.id), last, 3).progress.unlocked).toBe(last.id);
  });

  it("yo'lni tugatgan o'quvchiga keyin qo'shilgan bosqich ochiladi", () => {
    const store: Record<string, string> = { hb_game_journey_progress: JSON.stringify({ unlockedLevel: 15, levelStars: { 15: 2 } }) };
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null });
    expect(loadProgress().unlocked).toBe(16);
    store.hb_game_journey_progress = JSON.stringify({ unlockedLevel: 15, levelStars: { 14: 2 } });
    expect(loadProgress().unlocked).toBe(15);
    vi.unstubAllGlobals();
  });

  it('ball bo\'yicha yulduz', () => {
    expect(starsFromScore('word-blast', 100)).toBe(0);
    expect(starsFromScore('word-blast', 150)).toBe(1);
    expect(starsFromScore('word-blast', 900)).toBe(3);
  });

  it('kunlik seriya: bugun yoki kechadan orqaga sanaladi', () => {
    const now = new Date(2026, 11, 21, 12);
    expect(streakDays(now, ['2026-12-19', '2026-12-20', '2026-12-21'])).toBe(3);
    expect(streakDays(now, ['2026-12-19', '2026-12-20'])).toBe(2);
    expect(streakDays(now, ['2026-12-18'])).toBe(0);
  });
});

import { reconcileMoves } from './gameRoom';
describe('2 kishilik: yurishlarni tenglashtirish', () => {
  it("serverda bor, bizda yo'q yurishlar olinadi; bizda bor, serverga yetmagan o'z yurishlarimiz qayta yuboriladi", () => {
    const server = [{ seat: 0, move: 'a' }, { seat: 1, move: 'b' }];
    expect(reconcileMoves([{ seat: 0, move: 'a' }], server, 0).missing).toEqual([{ seat: 1, move: 'b' }]);
    const local = [...server, { seat: 0, move: 'c' }];
    expect(reconcileMoves(local, server, 0)).toEqual({ missing: [], resend: [{ seat: 0, move: 'c', ply: 2 }] });
  });
});
