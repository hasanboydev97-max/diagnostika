/**
 * Diagnostika natijasiga kirish tokenlari.
 *
 * Avval PIN brauzerda tekshirilardi: server natijani PIN bilan birga ochiq
 * qaytarardi, ya'ni 6 xonali ID ni bilgan har kim natijani (va PIN'ni) ko'ra olardi.
 * Endi PIN faqat serverda tekshiriladi va o'rniga shu natijaga bog'langan
 * qisqa muddatli imzolangan token beriladi.
 */
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

export const RESULT_TOKEN_HEADER = 'x-result-token';
export const RESULT_TOKENS_HEADER = 'x-result-tokens';
const PURPOSE = 'result_view';
const TTL = '30d';
const MAX_TOKENS_PER_REQUEST = 20;

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('CRITICAL: JWT_SECRET environment variable is not set!');
  return s;
};

export function signResultToken(resultId) {
  return jwt.sign({ purpose: PURPOSE, rid: String(resultId) }, secret(), { expiresIn: TTL });
}

/** Token yaroqli bo'lsa natija ID sini, aks holda null qaytaradi. */
export function verifyResultToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, secret());
    if (decoded?.purpose !== PURPOSE || !decoded.rid) return null;
    return String(decoded.rid);
  } catch {
    return null;
  }
}

/** So'rovdagi token aynan shu natijaga tegishlimi. */
export function hasResultAccess(req, resultId) {
  return verifyResultToken(req.headers[RESULT_TOKEN_HEADER]) === String(resultId);
}

/** `X-Result-Tokens: t1,t2,...` sarlavhasidagi barcha yaroqli natija ID lari. */
export function getAccessibleResultIds(req) {
  const raw = req.headers[RESULT_TOKENS_HEADER] || req.headers[RESULT_TOKEN_HEADER] || '';
  return String(raw)
    .split(',')
    .slice(0, MAX_TOKENS_PER_REQUEST)
    .map(t => verifyResultToken(t.trim()))
    .filter(Boolean);
}

/** Vaqt bo'yicha hujumlarga chidamli PIN taqqoslash. */
export function pinMatches(expected, given) {
  const a = Buffer.from(String(expected ?? ''));
  const b = Buffer.from(String(given ?? ''));
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

/** Natijadan maxfiy maydonlarni olib tashlaydi. */
export function toPublicResult(result) {
  if (!result) return result;
  const { pin: _pin, __v: _v, ...rest } = result;
  return rest;
}
