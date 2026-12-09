/**
 * Shaxmat masalasi mantig'i (qoidalar — chess.js).
 *  - "mat" masalalari: o'yinchi istalgan majburiy matni saqlaydigan yurish qilsa — to'g'ri
 *    (faqat kitobdagi bitta yurish emas). Raqib eng uzoq qarshilik ko'rsatadigan javobni tanlaydi.
 *  - "chiziq" masalalari (chess.com kunlik masalasi): PGN dagi yechim yo'li; mat qiluvchi yurish ham qabul.
 */
import { Chess, type Move, type Square } from 'chess.js';

export type Uci = string; // masalan "e2e4", "e7e8q"

export const toUci = (m: Pick<Move, 'from' | 'to' | 'promotion'>): Uci => m.from + m.to + (m.promotion || '');

export function moveFromUci(c: Chess, uci: Uci): Move | null {
  try {
    return c.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] || undefined });
  } catch {
    return null;
  }
}

/** Yurish navbati kelgan tomon n yurishda majburiy mat qila oladimi? */
export function hasMateIn(c: Chess, n: number): boolean {
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    const ok = c.isCheckmate() || (n > 1 && !c.isGameOver() && allRepliesMated(c, n - 1));
    c.undo();
    if (ok) return true;
  }
  return false;
}

/** Raqibning har qanday javobidan keyin ham n yurishda mat bormi? (navbat raqibda) */
export function allRepliesMated(c: Chess, n: number): boolean {
  const replies = c.moves({ verbose: true });
  if (!replies.length) return c.isCheckmate();
  return replies.every(r => { c.move(r); const v = hasMateIn(c, n); c.undo(); return v; });
}

/** Majburiy matni saqlaydigan yurishlar (maslahat uchun) */
export function winningMoves(c: Chess, n: number): Move[] {
  const out: Move[] = [];
  for (const m of c.moves({ verbose: true })) {
    c.move(m);
    const ok = c.isCheckmate() || (n > 1 && !c.isGameOver() && allRepliesMated(c, n - 1));
    c.undo();
    if (ok) out.push(m);
  }
  // Mat qiluvchi yurish birinchi turadi
  return out.sort((a, b) => Number(b.san.endsWith('#')) - Number(a.san.endsWith('#')));
}

/**
 * Raqib javobi: imkon qadar matni kechiktiradigan yurish (darhol mat bo'ladiganlardan qochadi).
 * Bir xil kuchlilar orasidan — tasodifiy, masala har safar bir xil bo'lib qolmasligi uchun.
 */
export function bestDefence(c: Chess, rnd: () => number = Math.random): Move | null {
  const replies = c.moves({ verbose: true });
  if (!replies.length) return null;
  const scored = replies.map(r => {
    c.move(r);
    const quick = hasMateIn(c, 1);
    c.undo();
    return { r, score: quick ? 0 : 1 };
  });
  const best = Math.max(...scored.map(s => s.score));
  const pool = scored.filter(s => s.score === best).map(s => s.r);
  return pool[Math.floor(rnd() * pool.length)] || null;
}

/** PGN dan boshlang'ich pozitsiya va yechim yo'li (UCI) */
export function parsePuzzlePgn(pgn: string, fenFallback?: string): { fen: string; line: Uci[] } | null {
  try {
    const g = new Chess();
    g.loadPgn(pgn);
    const fen = g.getHeaders().FEN || fenFallback;
    if (!fen) return null;
    const line = g.history({ verbose: true }).map(toUci);
    if (!line.length) return null;
    // Yo'lni boshlang'ich pozitsiyadan qayta o'ynab tekshiramiz
    const c = new Chess(fen);
    for (const u of line) if (!moveFromUci(c, u)) return null;
    return { fen, line };
  } catch {
    return null;
  }
}
