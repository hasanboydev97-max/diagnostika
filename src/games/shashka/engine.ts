/**
 * Shashka (o'zbek/rus shashkasi) dvigateli — UI dan mustaqil, to'liq testlanadi.
 *
 * Qoidalar:
 *  • 8×8 taxta, faqat qora kataklar; oq (o'yinchi) pastda va birinchi yuradi.
 *  • Oddiy dona oldinga bir katak yuradi; urishni oldinga ham, orqaga ham qiladi.
 *  • Dama (damka) diagonal bo'ylab istalgancha uzoqqa yuradi va uzoqdan uradi,
 *    urilgan donadan keyingi istalgan bo'sh katakka tushadi.
 *  • Urish majburiy; ketma-ket urish oxirigacha davom ettiriladi (qaysi zanjirni tanlash — ixtiyoriy).
 *    Dama urib tushganda, davom ettirish mumkin bo'lgan katak bo'lsa — o'shalardan biriga tushishi shart.
 *  • Urish paytida oxirgi qatorga yetgan dona darhol damaga aylanadi va urishni dama sifatida davom ettiradi.
 *  • "Turk urishi": urilgan donalar yurish tugagach olinadi; bitta donani ikki marta urib bo'lmaydi.
 *  • Yurishi qolmagan tomon yutqazadi. 30 ta yarim yurish davomida urish ham, oddiy dona yurishi ham
 *    bo'lmasa — durang (faqat damalar aylanib yursa).
 */

export type Side = 'w' | 'b';
export interface Piece { id: number; side: Side; king: boolean }
export type Cell = Piece | null;
export type Board = Cell[][];
export interface Pos { r: number; c: number }
export interface Move {
  from: Pos;
  /** Har bir sakrash/yurishdagi tushish kataklari (oddiy yurishda — bitta) */
  path: Pos[];
  /** Urilgan donalar (path bilan bir xil tartibda) */
  captured: Pos[];
  /** Yurish davomida damaga aylanadimi */
  promotes: boolean;
}

export const SIZE = 8;
const DIRS: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export const opponent = (s: Side): Side => (s === 'w' ? 'b' : 'w');
const inside = (r: number, c: number) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
/** Oq yuqoriga (r kamayadi), qora pastga yuradi */
const forward = (s: Side) => (s === 'w' ? -1 : 1);
const lastRow = (s: Side) => (s === 'w' ? 0 : SIZE - 1);

export function initialBoard(): Board {
  let id = 1;
  return Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => {
      if ((r + c) % 2 === 0) return null;
      if (r < 3) return { id: id++, side: 'b' as Side, king: false };
      if (r > 4) return { id: id++, side: 'w' as Side, king: false };
      return null;
    }));
}

export const cloneBoard = (b: Board): Board => b.map(row => row.slice());

/** Bitta donaning urish zanjirlari (DFS). captured — shu zanjirda allaqachon urilgan kataklar */
function captureChains(b: Board, from: Pos, side: Side, king: boolean, captured: Pos[], path: Pos[], origin: Pos, out: Move[]) {
  let extended = false;
  const isCaptured = (r: number, c: number) => captured.some(p => p.r === r && p.c === c);
  // Yuradigan dona o'z boshlang'ich katagidan o'tishi mumkin — u bo'sh deb hisoblanadi
  const at = (r: number, c: number): Cell => (r === origin.r && c === origin.c ? null : b[r][c]);

  for (const [dr, dc] of DIRS) {
    if (king) {
      let r = from.r + dr;
      let c = from.c + dc;
      while (inside(r, c) && at(r, c) === null) { r += dr; c += dc; }
      if (!inside(r, c)) continue;
      const target = at(r, c);
      if (!target || target.side === side || isCaptured(r, c)) continue;
      const enemy = { r, c };
      const landings: Pos[] = [];
      let lr = r + dr;
      let lc = c + dc;
      while (inside(lr, lc) && at(lr, lc) === null) { landings.push({ r: lr, c: lc }); lr += dr; lc += dc; }
      if (!landings.length) continue;
      // Davom ettirish mumkin bo'lgan tushish kataklari bo'lsa — faqat ular
      const continuing = landings.filter(l => hasFurtherCapture(b, l, side, true, [...captured, enemy], origin));
      for (const l of continuing.length ? continuing : landings) {
        extended = true;
        captureChains(b, l, side, true, [...captured, enemy], [...path, l], origin, out);
      }
    } else {
      const mr = from.r + dr;
      const mc = from.c + dc;
      const lr = from.r + 2 * dr;
      const lc = from.c + 2 * dc;
      if (!inside(lr, lc)) continue;
      const target = at(mr, mc);
      if (!target || target.side === side || isCaptured(mr, mc) || at(lr, lc) !== null) continue;
      extended = true;
      const land = { r: lr, c: lc };
      const promotesHere = lr === lastRow(side);
      captureChains(b, land, side, promotesHere, [...captured, { r: mr, c: mc }], [...path, land], origin, out);
    }
  }

  if (!extended && path.length) {
    const promotes = path.some(p => p.r === lastRow(side));
    out.push({ from: origin, path, captured, promotes });
  }
}

function hasFurtherCapture(b: Board, from: Pos, side: Side, king: boolean, captured: Pos[], origin: Pos): boolean {
  const tmp: Move[] = [];
  captureChains(b, from, side, king, captured, [from], origin, tmp);
  return tmp.some(m => m.captured.length > captured.length);
}

/** Bitta donaning barcha yurishlari (urish majburiyligi hisobga olinmagan) */
export function pieceMoves(b: Board, from: Pos): { captures: Move[]; quiet: Move[] } {
  const piece = b[from.r][from.c];
  if (!piece) return { captures: [], quiet: [] };
  const captures: Move[] = [];
  captureChains(b, from, piece.side, piece.king, [], [], from, captures);

  const quiet: Move[] = [];
  for (const [dr, dc] of DIRS) {
    if (!piece.king && dr !== forward(piece.side)) continue;
    let r = from.r + dr;
    let c = from.c + dc;
    while (inside(r, c) && b[r][c] === null) {
      quiet.push({ from, path: [{ r, c }], captured: [], promotes: !piece.king && r === lastRow(piece.side) });
      if (!piece.king) break;
      r += dr;
      c += dc;
    }
  }
  return { captures, quiet };
}

/** Tomonning qonuniy yurishlari: urish bo'lsa — faqat urishlar */
export function legalMoves(b: Board, side: Side): Move[] {
  const captures: Move[] = [];
  const quiet: Move[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = b[r][c];
      if (!p || p.side !== side) continue;
      const m = pieceMoves(b, { r, c });
      captures.push(...m.captures);
      quiet.push(...m.quiet);
    }
  }
  return captures.length ? captures : quiet;
}

export function applyMove(b: Board, m: Move): Board {
  const nb = cloneBoard(b);
  const piece = nb[m.from.r][m.from.c];
  if (!piece) return nb;
  const to = m.path[m.path.length - 1];
  nb[m.from.r][m.from.c] = null;
  for (const cap of m.captured) nb[cap.r][cap.c] = null;
  nb[to.r][to.c] = m.promotes && !piece.king ? { ...piece, king: true } : piece;
  return nb;
}

export function countPieces(b: Board) {
  const res = { w: 0, b: 0, wKings: 0, bKings: 0 };
  for (const row of b) for (const p of row) {
    if (!p) continue;
    res[p.side]++;
    if (p.king) res[p.side === 'w' ? 'wKings' : 'bKings']++;
  }
  return res;
}

// ─── Baholash va sun'iy intellekt ────────────────────────────────────────────

const MAN = 100;
const KING = 320;

/** Pozitsiya bahosi `side` nuqtai nazaridan (musbat — `side` uchun yaxshi) */
export function evaluate(b: Board, side: Side): number {
  let score = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = b[r][c];
      if (!p) continue;
      let v = p.king ? KING : MAN;
      if (!p.king) {
        const advance = p.side === 'w' ? SIZE - 1 - r : r; // 0..7
        v += advance * 4;
        if (r === (p.side === 'w' ? SIZE - 1 : 0)) v += 8; // orqa qatorni qo'riqlash
      }
      if (c >= 2 && c <= 5 && r >= 2 && r <= 5) v += 6; // markaz
      if (c === 0 || c === SIZE - 1) v -= 3; // chet — kam harakatchan
      score += p.side === side ? v : -v;
    }
  }
  return score;
}

const orderMoves = (moves: Move[]) =>
  [...moves].sort((a, b) => b.captured.length - a.captured.length || Number(b.promotes) - Number(a.promotes));

interface SearchCtx { deadline: number; nodes: number; aborted: boolean }

function negamax(b: Board, side: Side, depth: number, alpha: number, beta: number, ctx: SearchCtx, extension: number): number {
  ctx.nodes++;
  if ((ctx.nodes & 1023) === 0 && performance.now() > ctx.deadline) ctx.aborted = true;
  if (ctx.aborted) return 0;

  const moves = legalMoves(b, side);
  if (!moves.length) return -100000 - depth; // yurish yo'q — mag'lubiyat (tezroq yutqazish yomonroq)
  // Urish majburiy bo'lgan holatda chuqurlikni cho'zamiz (taktik "gorizont" xatolarining oldini oladi)
  if (depth <= 0) {
    if (moves[0].captured.length && extension > 0) {
      depth = 1;
      extension--;
    } else {
      return evaluate(b, side);
    }
  }

  let best = -Infinity;
  for (const m of orderMoves(moves)) {
    const v = -negamax(applyMove(b, m), opponent(side), depth - 1, -beta, -alpha, ctx, extension);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** Qiyinlik bosqichlari: chuqurlik, vaqt chegarasi va "xato qilish" ehtimoli */
export const AI_LEVELS: Record<number, { depth: number; timeMs: number; blunder: number }> = {
  1: { depth: 1, timeMs: 150, blunder: 0.35 },
  2: { depth: 2, timeMs: 250, blunder: 0.15 },
  3: { depth: 4, timeMs: 500, blunder: 0.05 },
  4: { depth: 6, timeMs: 800, blunder: 0 },
  5: { depth: 9, timeMs: 1300, blunder: 0 },
};

/**
 * Eng yaxshi yurishni tanlaydi (iterativ chuqurlashtirish + alfa-beta).
 * random — testlar uchun almashtiriladigan tasodif manbai.
 */
export function chooseMove(b: Board, side: Side, level: number, random: () => number = Math.random): Move | null {
  const moves = legalMoves(b, side);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  const cfg = AI_LEVELS[level] || AI_LEVELS[3];

  // Past bosqichlarda ba'zan "odamga o'xshab" xato qiladi
  if (cfg.blunder && random() < cfg.blunder) return moves[Math.floor(random() * moves.length)];

  const ctx: SearchCtx = { deadline: performance.now() + cfg.timeMs, nodes: 0, aborted: false };
  let bestMove = orderMoves(moves)[0];
  for (let depth = 1; depth <= cfg.depth; depth++) {
    let iterBest: Move | null = null;
    let iterScore = -Infinity;
    const candidates: Move[] = [];
    for (const m of orderMoves(moves)) {
      const v = -negamax(applyMove(b, m), opponent(side), depth - 1, -Infinity, -iterScore + 1, ctx, 6);
      if (ctx.aborted) break;
      if (v > iterScore) { iterScore = v; iterBest = m; candidates.length = 0; candidates.push(m); }
      else if (v === iterScore) candidates.push(m);
    }
    if (ctx.aborted) break;
    if (iterBest) bestMove = candidates[Math.floor(random() * candidates.length)];
  }
  return bestMove;
}

/** O'yin holati: kim yutdi yoki durang */
export function gameResult(b: Board, toMove: Side, quietPlies: number): 'w' | 'b' | 'draw' | null {
  if (!legalMoves(b, toMove).length) return opponent(toMove);
  if (quietPlies >= 30) return 'draw';
  return null;
}

/** Yurish "sokin"mi (durang hisoblagichi uchun): urish yo'q va oddiy dona yurmagan */
export const isQuietKingMove = (b: Board, m: Move) => !m.captured.length && Boolean(b[m.from.r][m.from.c]?.king);
