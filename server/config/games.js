/**
 * O'yinlar reytingi uchun qoidalar.
 *
 * Har o'yin uchun maksimal mumkin bo'lgan ball o'yinning o'z formulasidan hisoblanadi:
 * o'yin davomida HAR SONIYADA bitta to'g'ri javob va uzluksiz combo — ya'ni amalda erishib
 * bo'lmaydigan eng yaxshi holat. Bu halol o'yinchini hech qachon rad etmaydi, lekin
 * qo'lda yuborilgan soxta ballarni (masalan 999999) to'sadi.
 *
 * Ball formulasi: har to'g'ri javob = base + step × combo (combo 0 dan boshlanadi).
 * N ta ketma-ket to'g'ri javob uchun jami: base·N + step·N(N−1)/2.
 * O'yindagi formulalar o'zgarsa, shu jadvalni ham yangilang.
 */
const maxScore = ({ base, step, seconds }) => base * seconds + (step * seconds * (seconds - 1)) / 2;

export const GAME_SCORE_RULES = {
  // src/pages/Games/EnglishWords.tsx — 60 s, 10 + combo×2
  'english-words': { base: 10, step: 2, seconds: 60 },
  // src/pages/Games/RussianWords.tsx — 60 s, 10 + combo×2
  'russian-words': { base: 10, step: 2, seconds: 60 },
  // src/pages/Games/FormulaChain.tsx — 75 s, 50 + combo×10
  'formula-chain': { base: 50, step: 10, seconds: 75 },
  // src/pages/Games/MatchMaster.tsx — 90 s, 40 + combo×10 (bitta juftlik)
  'match-master': { base: 40, step: 10, seconds: 90 },
  // src/pages/Games/MistakeInspector.tsx — 80 s, 60 + combo×15
  'mistake-inspector': { base: 60, step: 15, seconds: 80 },
  // src/pages/Games/WordBlast.tsx — 60 s, 30 + combo×10
  'word-blast': { base: 30, step: 10, seconds: 60 },
  // src/games/penalty/engine.ts — 10 zarba, gol = 100 + ketma-ket gollar×20
  penalty: { base: 100, step: 20, seconds: 10 },
  // src/games/globe/engine.ts — 10 ta joy, har biri 1000 gacha (masofaga qarab)
  'globe-pin': { base: 1000, step: 0, seconds: 10 },
  // src/games/pc/engine.ts — 6 qism × 2 harakat (tanish, o'rnatish), har biri 100
  'pc-build': { base: 100, step: 0, seconds: 12 },
};

export const GAME_MAX_SCORES = Object.fromEntries(
  Object.entries(GAME_SCORE_RULES).map(([id, rule]) => [id, maxScore(rule)]),
);

export const ALLOWED_GAME_IDS = Object.keys(GAME_SCORE_RULES);

/** Ism: 1–30 belgi; harflar (lotin, kirill), raqamlar, bo'sh joy va ' ‘ ’ ʻ ʼ - _ . */
export const PLAYER_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '‘’ʻʼ\-_.]{0,29}$/u;

/**
 * Ball yuborish so'rovini tekshiradi.
 * @returns {{ ok: true, value: { playerName: string, gameId: string, score: number } } | { ok: false, status: number, message: string }}
 */
export function validateScoreSubmission(body) {
  const { playerName, gameId, score } = body || {};

  if (typeof gameId !== 'string' || !ALLOWED_GAME_IDS.includes(gameId.trim())) {
    return { ok: false, status: 400, message: "Noma'lum o'yin" };
  }
  const gid = gameId.trim();

  if (typeof playerName !== 'string') {
    return { ok: false, status: 400, message: 'Ism kiritilmagan' };
  }
  const name = playerName.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!PLAYER_NAME_RE.test(name)) {
    return { ok: false, status: 400, message: "Ism 1–30 belgidan iborat bo'lsin: faqat harf, raqam va bo'sh joy" };
  }

  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0) {
    return { ok: false, status: 400, message: "Ball noto'g'ri" };
  }
  if (score > GAME_MAX_SCORES[gid]) {
    return { ok: false, status: 400, message: "Ball bu o'yin uchun mumkin bo'lgan chegaradan oshib ketdi" };
  }

  return { ok: true, value: { playerName: name.toUpperCase(), gameId: gid, score } };
}
