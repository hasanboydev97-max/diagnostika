/**
 * O'yinlar sinf rejimi (o'quvchi tomoni): sinf kodi bilan kirish, sessiya va javoblarni yuborish.
 * O'quvchi to'liq hisob ochmaydi — server bergan qisqa muddatli imzolangan token saqlanadi.
 */
import { GAME_CLASS_STORAGE_KEY } from '../hooks/useGameContent';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api') as string;

export interface GameClassSession {
  code: string;
  name: string;
  className: string;
  token: string;
}

export function getGameClassSession(): GameClassSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(GAME_CLASS_STORAGE_KEY) || 'null');
    return s?.token && s?.code && s?.name ? s : null;
  } catch {
    return null;
  }
}

export function clearGameClassSession() {
  localStorage.removeItem(GAME_CLASS_STORAGE_KEY);
}

export async function joinGameClass(code: string, name: string): Promise<GameClassSession> {
  const res = await fetch(`${API_URL}/games/classes/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim().toUpperCase(), name: name.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Sinfga kirib bo'lmadi");
  const session: GameClassSession = { code: data.code, name: data.name, className: data.className, token: data.token };
  localStorage.setItem(GAME_CLASS_STORAGE_KEY, JSON.stringify(session));
  return session;
}

/** Sessiya hali yaroqlimi (sinf faol, token muddati tugamagan) — yaroqsiz bo'lsa tozalanadi */
export async function verifyGameClassSession(): Promise<GameClassSession | null> {
  const s = getGameClassSession();
  if (!s) return null;
  try {
    const res = await fetch(`${API_URL}/games/class-session`, { headers: { 'X-Game-Token': s.token } });
    if (res.status === 401 || res.status === 403) {
      clearGameClassSession();
      return null;
    }
    return s; // tarmoq xatosida sessiyani saqlab qolamiz
  } catch {
    return s;
  }
}

export async function fetchClassLeaderboard(): Promise<{ rank: number; name: string; correct: number; accuracy: number; me: boolean }[]> {
  const s = getGameClassSession();
  if (!s) return [];
  const res = await fetch(`${API_URL}/games/class-leaderboard`, { headers: { 'X-Game-Token': s.token } });
  return res.ok ? res.json() : [];
}

// ─── Javoblar: bufer va to'plab yuborish ─────────────────────────────────────

export interface GameAnswerInput {
  gameId: string;
  isCorrect: boolean;
  contentId?: string | null;
  subject?: string;
  topic?: string;
}

const buffer: (GameAnswerInput & { timeMs: number | null })[] = [];
const lastAnswerAt: Record<string, number> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Javobni yozadi (faqat sinf sessiyasi bo'lsa). timeMs — shu o'yindagi oldingi javobdan beri o'tgan vaqt.
 * Javoblar 4 soniyada bir marta (yoki 20 tadan) to'plab yuboriladi; sahifa yopilganda ham jo'natiladi.
 */
export function recordGameAnswer(answer: GameAnswerInput) {
  if (!getGameClassSession()) return;
  const now = Date.now();
  const prev = lastAnswerAt[answer.gameId];
  lastAnswerAt[answer.gameId] = now;
  buffer.push({ ...answer, timeMs: prev && now - prev < 10 * 60 * 1000 ? now - prev : null });
  if (buffer.length >= 20) void flushGameAnswers();
  else if (!flushTimer) flushTimer = setTimeout(() => void flushGameAnswers(), 4000);
}

/**
 * Kontent elementidan hisobot uchun meta: serverdan kelgan bo'lsa id/fan/mavzu, o'rnatilgan
 * (zaxira) ma'lumot bo'lsa — berilgan standart fan va mavzu.
 */
export function answerMeta(item: unknown, fallbackSubject: string, fallbackTopic = '') {
  const it = (item || {}) as { id?: unknown; _meta?: { subject?: string; topic?: string } };
  return {
    contentId: typeof it.id === 'string' && /^[a-f0-9]{24}$/.test(it.id) ? it.id : null,
    subject: it._meta?.subject || fallbackSubject,
    topic: it._meta?.topic || fallbackTopic,
  };
}

/** O'yin boshlanganda chaqiriladi — birinchi javob vaqti o'yin boshidan hisoblansin */
export function markGameStart(gameId: string) {
  lastAnswerAt[gameId] = Date.now();
}

export async function flushGameAnswers(keepalive = false) {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  const s = getGameClassSession();
  if (!s || buffer.length === 0) return;
  const batch = buffer.splice(0, 50);
  try {
    const res = await fetch(`${API_URL}/games/answers`, {
      method: 'POST',
      keepalive,
      headers: { 'Content-Type': 'application/json', 'X-Game-Token': s.token },
      body: JSON.stringify({ answers: batch }),
    });
    if (res.status === 401) clearGameClassSession();
    else if (!res.ok && res.status >= 500) buffer.unshift(...batch); // keyinroq qayta urinamiz
  } catch {
    buffer.unshift(...batch);
  }
  if (buffer.length) flushTimer = setTimeout(() => void flushGameAnswers(), 8000);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushGameAnswers(true); });
}
