/**
 * O'yinlar sinf rejimi (o'quvchi tomoni): sinfni tanlab, ism-familiya bilan kirish (kod shart emas),
 * sessiya va javoblarni yuborish. O'quvchi hisob ochmaydi — server bergan imzolangan token saqlanadi.
 * Sinf va ism alohida "profil" sifatida ham saqlanadi: token muddati tugasa, o'quvchi avtomatik qayta kiradi.
 */
import { GAME_CLASS_STORAGE_KEY } from '../hooks/useGameContent';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api') as string;
const PROFILE_KEY = 'hb_game_student';
/** Sinfsiz o'ynayotgan o'quvchining ismi (faqat ism, telefonda) */
const GUEST_NAME_KEY = 'hb_game_player';

export interface GameClassSession {
  classId?: string;
  code: string;
  name: string;
  className: string;
  token: string;
}

/** Telefonda eslab qolinadigan o'quvchi profili (keyingi safar bitta tugma bilan kirish uchun) */
export interface GameStudentProfile {
  classId: string;
  className: string;
  name: string;
  teacherName?: string;
  schoolName?: string;
}

export interface DirectoryClass { id: string; name: string; teacherName: string; schoolName: string }

export function getGameClassSession(): GameClassSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(GAME_CLASS_STORAGE_KEY) || 'null');
    return s?.token && s?.name ? s : null;
  } catch {
    return null;
  }
}

export function getStudentProfile(): GameStudentProfile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    return p?.classId && p?.name ? p : null;
  } catch {
    return null;
  }
}

/** O'yinlardagi ism maydoni uchun: sinfga kirgan o'quvchining ismi (qayta yozmasligi uchun) */
export function defaultPlayerName(): string {
  return getGameClassSession()?.name || getStudentProfile()?.name || getGuestName();
}

/** Sinfsiz o'quvchi: faqat ism-familiya telefonda saqlanadi */
export function getGuestName(): string {
  try { return (localStorage.getItem(GUEST_NAME_KEY) || '').trim(); } catch { return ''; }
}

export function saveGuestName(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 30);
  if (clean) localStorage.setItem(GUEST_NAME_KEY, clean);
  return clean;
}

/** Sinfdan chiqish: sessiya ham, saqlangan profil ham o'chiriladi (boshqa o'quvchi kirishi uchun) */
export function clearGameClassSession() {
  localStorage.removeItem(GAME_CLASS_STORAGE_KEY);
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(GUEST_NAME_KEY);
}

/** O'qituvchi sinflari (havola orqali) yoki maktab/o'qituvchi nomi bo'yicha qidiruv */
export async function fetchClassDirectory(params: { t?: string; q?: string }): Promise<DirectoryClass[]> {
  const qs = new URLSearchParams();
  if (params.t) qs.set('t', params.t);
  if (params.q) qs.set('q', params.q);
  const res = await fetch(`${API_URL}/games/classes/directory?${qs}`);
  if (!res.ok) throw new Error("Sinflarni yuklab bo'lmadi");
  return (await res.json()).classes || [];
}

/** Sinfga kirish: sinf tanlangan bo'lsa classId, eski havola/QR bo'lsa — kod */
export async function joinGameClass(
  target: { classId?: string; code?: string },
  name: string,
  meta: { teacherName?: string; schoolName?: string } = {},
): Promise<GameClassSession> {
  const res = await fetch(`${API_URL}/games/classes/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classId: target.classId, code: target.code?.trim().toUpperCase(), name: name.trim() }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Sinfga kirib bo'lmadi");
  const session: GameClassSession = { classId: data.classId, code: data.code, name: data.name, className: data.className, token: data.token };
  localStorage.setItem(GAME_CLASS_STORAGE_KEY, JSON.stringify(session));
  const profile: GameStudentProfile = { classId: data.classId, className: data.className, name: data.name, ...meta };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  saveGuestName(data.name);
  return session;
}

/**
 * Sessiya yaroqlimi? Token muddati tugagan bo'lsa — saqlangan profil bilan jimgina qayta kiradi.
 * Sinf yopilgan bo'lsa sessiya tozalanadi.
 */
export async function verifyGameClassSession(): Promise<GameClassSession | null> {
  const s = getGameClassSession();
  const profile = getStudentProfile();
  if (!s && !profile) return null;
  try {
    if (s) {
      const res = await fetch(`${API_URL}/games/class-session`, { headers: { 'X-Game-Token': s.token } });
      if (res.ok) return s;
      if (res.status !== 401 && res.status !== 403) return s; // server xatosi — sessiyani saqlab qolamiz
      localStorage.removeItem(GAME_CLASS_STORAGE_KEY);
    }
    if (profile) {
      try {
        return await joinGameClass({ classId: profile.classId }, profile.name, { teacherName: profile.teacherName, schoolName: profile.schoolName });
      } catch {
        return null; // sinf yopilgan yoki tarif tugagan — o'quvchi sinfni qayta tanlaydi
      }
    }
    return null;
  } catch {
    return s; // tarmoq xatosi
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
