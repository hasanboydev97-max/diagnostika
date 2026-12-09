import { describe, it, expect } from 'vitest';
import {
  initialBoard, legalMoves, applyMove, chooseMove, gameResult, countPieces, SIZE,
  type Board, type Side,
} from './engine';

/** Bo'sh taxta va berilgan donalar: [r, c, side, king?] */
function board(pieces: [number, number, Side, boolean?][]): Board {
  const b: Board = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  pieces.forEach(([r, c, side, king], i) => { b[r][c] = { id: i + 1, side, king: Boolean(king) }; });
  return b;
}
const key = (p: { r: number; c: number }) => `${p.r},${p.c}`;

describe("boshlang'ich holat", () => {
  it('har tomonda 12 ta dona, faqat qora kataklarda; oqning 7 ta yurishi bor', () => {
    const b = initialBoard();
    expect(countPieces(b)).toMatchObject({ w: 12, b: 12 });
    b.forEach((row, r) => row.forEach((p, c) => { if (p) expect((r + c) % 2).toBe(1); }));
    expect(legalMoves(b, 'w')).toHaveLength(7);
  });
});

describe('urish qoidalari', () => {
  it('urish majburiy — boshqa donaning oddiy yurishi taklif qilinmaydi', () => {
    const b = board([[5, 0, 'w'], [4, 1, 'b'], [6, 5, 'w']]);
    const moves = legalMoves(b, 'w');
    expect(moves).toHaveLength(1);
    expect(moves[0].captured.map(key)).toEqual(['4,1']);
  });

  it('oddiy dona orqaga ham uradi', () => {
    const b = board([[3, 2, 'w'], [4, 3, 'b']]);
    const moves = legalMoves(b, 'w');
    expect(moves.map(m => key(m.path[0]))).toEqual(['5,4']);
  });

  it('ketma-ket urish oxirigacha davom etadi', () => {
    const b = board([[7, 0, 'w'], [6, 1, 'b'], [4, 3, 'b'], [2, 5, 'b']]);
    const [m] = legalMoves(b, 'w');
    expect(m.captured).toHaveLength(3);
    expect(m.path.map(key)).toEqual(['5,2', '3,4', '1,6']);
    const after = applyMove(b, m);
    expect(countPieces(after).b).toBe(0);
    expect(after[1][6]?.side).toBe('w');
  });

  it('urish paytida damaga aylangan dona dama sifatida urishni davom ettiradi', () => {
    // Oq 2,1 dan 1,2 ni urib 0,3 ga tushadi (dama), keyin dama sifatida uzoqdagi 3,6 ni uradi
    const b = board([[2, 1, 'w'], [1, 2, 'b'], [3, 6, 'b']]);
    const moves = legalMoves(b, 'w');
    const longest = moves.reduce((a, m) => (m.captured.length > a.captured.length ? m : a));
    expect(longest.captured.map(key)).toEqual(['1,2', '3,6']);
    expect(longest.promotes).toBe(true);
    const after = applyMove(b, longest);
    const to = longest.path[longest.path.length - 1];
    expect(after[to.r][to.c]).toMatchObject({ side: 'w', king: true });
  });

  it("bitta donani ikki marta urib bo'lmaydi (turk urishi) va urilgan dona yo'lni to'sadi", () => {
    // Dama aylana bo'ylab bir xil donani qayta urishga urinmasligi kerak
    const b = board([[7, 0, 'w', true], [5, 2, 'b'], [2, 5, 'b']]);
    for (const m of legalMoves(b, 'w')) {
      const seen = new Set(m.captured.map(key));
      expect(seen.size).toBe(m.captured.length);
    }
  });
});

describe('dama', () => {
  it('diagonal bo\'ylab uzoqqa yuradi', () => {
    const b = board([[7, 0, 'w', true]]);
    expect(legalMoves(b, 'w')).toHaveLength(7);
  });

  it('uzoqdan uradi va urilgan donadan keyingi istalgan bo\'sh katakka tushadi', () => {
    const b = board([[7, 0, 'w', true], [4, 3, 'b']]);
    const moves = legalMoves(b, 'w');
    expect(moves.every(m => m.captured.length === 1)).toBe(true);
    expect(moves.map(m => key(m.path[0])).sort()).toEqual(['0,7', '1,6', '2,5', '3,4']);
  });

  it('davom ettirish mumkin bo\'lsa, faqat davom etadigan katakka tushadi', () => {
    const b = board([[7, 0, 'w', true], [5, 2, 'b'], [2, 1, 'b']]);
    const moves = legalMoves(b, 'w');
    expect(moves.every(m => m.captured.length === 2)).toBe(true);
  });
});

describe("oddiy dona yurishi va damaga chiqish", () => {
  it('faqat oldinga yuradi; oxirgi qatorga yetsa damaga aylanadi', () => {
    const b = board([[1, 2, 'w']]);
    const moves = legalMoves(b, 'w');
    expect(moves.map(m => key(m.path[0])).sort()).toEqual(['0,1', '0,3']);
    expect(moves.every(m => m.promotes)).toBe(true);
    expect(applyMove(b, moves[0])[0][moves[0].path[0].c]?.king).toBe(true);
  });
});

describe("o'yin natijasi", () => {
  it("yurishi qolmagan tomon yutqazadi; uzoq vaqt urishsiz dama yurishlari — durang", () => {
    const blocked = board([[0, 1, 'b'], [1, 0, 'w'], [1, 2, 'w'], [2, 3, 'w']]);
    expect(gameResult(blocked, 'b', 0)).toBe('w');
    expect(gameResult(initialBoard(), 'w', 30)).toBe('draw');
    expect(gameResult(initialBoard(), 'w', 0)).toBeNull();
  });
});

describe("sun'iy intellekt", () => {
  it('bitta qonuniy yurish bo\'lsa — o\'shani qaytaradi', () => {
    const b = board([[5, 2, 'b'], [6, 1, 'w']]);
    expect(chooseMove(b, 'w', 5)?.captured.map(key)).toEqual(['5,2']);
  });

  it('kuchli bosqichda bir yurishda dona boy bermaydi', () => {
    // Qora 2,3 dagi dona 3,2 ga yursa — oq 4,1 dan uni uradi; 3,4 ga yurish xavfsiz
    const b = board([[2, 3, 'b'], [4, 1, 'w'], [7, 6, 'w']]);
    const m = chooseMove(b, 'b', 5, () => 0.5);
    expect(key(m!.path[0])).toBe('3,4');
  });

  it('ikki tomonga ham yaroqli yurish qaytaradi', () => {
    let b = initialBoard();
    let side: Side = 'w';
    for (let i = 0; i < 6; i++) {
      const m = chooseMove(b, side, 3, () => 0.5)!;
      expect(legalMoves(b, side)).toContainEqual(m);
      b = applyMove(b, m);
      side = side === 'w' ? 'b' : 'w';
    }
  });
});
