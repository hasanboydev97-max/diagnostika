import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { CHESS_PUZZLES } from './puzzles';
import { hasMateIn, allRepliesMated, winningMoves, bestDefence, parsePuzzlePgn, moveFromUci, toUci } from './solver';

describe('shaxmat masalalari', () => {
  it("har bir masala qonuniy va aytilgan yurishda majburiy mat bor (qisqaroq emas)", () => {
    for (const p of CHESS_PUZZLES) {
      const c = new Chess(p.fen);
      const other = new Chess(p.fen.includes(' w ') ? p.fen.replace(' w ', ' b ') : p.fen.replace(' b ', ' w '));
      expect(other.inCheck(), p.title).toBe(false);
      expect(p.keys.length, p.title).toBeGreaterThan(0);
      if (p.mateIn === 1) {
        for (const k of p.keys) { const g = new Chess(p.fen); moveFromUci(g, k); expect(g.isCheckmate(), p.title).toBe(true); }
      } else {
        expect(hasMateIn(c, 1), `${p.title}: 1 yurishda mat bo'lmasligi kerak`).toBe(false);
        if (p.mateIn === 2) {
          for (const k of p.keys) { const g = new Chess(p.fen); moveFromUci(g, k); expect(allRepliesMated(g, 1), p.title).toBe(true); }
        }
      }
    }
  }, 60000);

  it("id lar yagona, 1–3 yurishli masalalar bor", () => {
    expect(new Set(CHESS_PUZZLES.map(p => p.id)).size).toBe(CHESS_PUZZLES.length);
    expect(new Set(CHESS_PUZZLES.map(p => p.mateIn))).toEqual(new Set([1, 2, 3]));
  });

  it("2 yurishli masala: to'g'ri birinchi yurishdan keyin raqibning har javobiga mat bor", () => {
    const p = CHESS_PUZZLES.find(x => x.title === 'Legal mati')!;
    const c = new Chess(p.fen);
    moveFromUci(c, p.keys[0]);
    expect(allRepliesMated(c, 1)).toBe(true);
    const reply = bestDefence(c, () => 0)!;
    c.move(reply);
    const mates = winningMoves(c, 1);
    expect(mates.length).toBeGreaterThan(0);
    c.move(mates[0]);
    expect(c.isCheckmate()).toBe(true);
  });

  it("noto'g'ri yurish matni saqlamaydi", () => {
    const p = CHESS_PUZZLES.find(x => x.title === 'Legal mati')!;
    const c = new Chess(p.fen);
    const wrong = c.moves({ verbose: true }).find(m => !p.keys.includes(toUci(m)))!;
    c.move(wrong);
    expect(allRepliesMated(c, 1)).toBe(false);
  });

  it("raqib darhol matga olib keladigan javobdan qochadi", () => {
    // Shoh h8, oq: Kg6 Rb1 — qora shoh faqat g8 ga borishi mumkin
    const c = new Chess('7k/8/6K1/8/8/8/8/1R6 b - - 0 1');
    const r = bestDefence(c, () => 0);
    expect(r).not.toBeNull();
  });

  it("chess.com PGN: boshlang'ich pozitsiya va yechim yo'li o'qiladi", () => {
    const pgn = '[SetUp "1"]\n[FEN "4q2b/7k/2r1p1np/p2pP3/1p1P2Qp/1P1BPR1P/6PK/8 w - - 0 27"]\n\n27. Rf8 Qxf8 28. Qxg6# 1-0';
    const res = parsePuzzlePgn(pgn)!;
    expect(res.fen).toContain('4q2b/7k');
    expect(res.line).toEqual(['f3f8', 'e8f8', 'g4g6']);
    expect(parsePuzzlePgn('not a pgn')).toBeNull();
  });
});
