import { useEffect, useState } from 'react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api') as string;

/** O'quvchi sinf kodi bilan kirgan bo'lsa (3-bosqich) — o'qituvchining kontenti ham beriladi */
export const GAME_CLASS_STORAGE_KEY = 'hb_game_class';

export type GameContentParams = Record<string, string | number | undefined | null>;

/**
 * O'yin kontentini serverdan oladi. Server ishlamasa, vaqt tugasa yoki bo'sh ro'yxat qaytsa — null.
 * Chaqiruvchi o'zining o'rnatilgan (zaxira) ma'lumotidan foydalanadi.
 */
export async function fetchGameContent<T = Record<string, unknown>>(
  gameId: string,
  params: GameContentParams = {},
  timeoutMs = 6000,
): Promise<(T & { id: string })[] | null> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const headers: Record<string, string> = {};
  const token = localStorage.getItem('teacher_token');
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    // Sinfga kirgan o'quvchi: server o'qituvchisining kontentini ham qo'shib beradi
    const cls = JSON.parse(localStorage.getItem(GAME_CLASS_STORAGE_KEY) || 'null');
    if (cls?.token) headers['X-Game-Token'] = cls.token;
  } catch { /* sessiya yo'q */ }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}/games/content/${gameId}?${qs.toString()}`, { headers, signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.items) && data.items.length > 0 ? data.items : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * React hook: kontent serverdan yuklanguncha (va server ishlamasa) zaxira ma'lumot qaytariladi,
 * shuning uchun o'yin hech qachon bo'sh qolmaydi.
 */
export function useGameContent<T>(
  gameId: string,
  fallback: T[],
  params: GameContentParams = {},
  map?: (item: any) => T,
) {
  const [items, setItems] = useState<T[]>(fallback);
  const [source, setSource] = useState<'fallback' | 'server'>('fallback');
  const key = JSON.stringify(params);

  useEffect(() => {
    let alive = true;
    fetchGameContent(gameId, params).then(data => {
      if (!alive || !data) return;
      setItems(map ? data.map(map) : (data as unknown as T[]));
      setSource('server');
    });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, key]);

  return { items, source };
}
