/**
 * Internet uzilganda topshirilgan test natijalari navbati.
 *
 * O'quvchi "Yakunlash" ni bosganda aloqa bo'lmasa, natija shu yerga (localStorage) yoziladi
 * va aloqa tiklanishi bilan (yoki sayt keyingi safar ochilganda) avtomatik serverga yuboriladi.
 */
const KEY = 'pending_test_submissions';
const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api') as string;

export interface PendingSubmission {
  id: string;
  testId?: string;
  [key: string]: unknown;
}

export type SubmitResponse = {
  id?: string;
  score?: number;
  totalScore?: number;
  correctness?: boolean[] | null;
  questions?: unknown[];
};

function read(): PendingSubmission[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list: PendingSubmission[]) {
  try {
    if (list.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* localStorage to'lgan yoki o'chirilgan — e'tiborsiz */
  }
}

export function queueSubmission(payload: PendingSubmission) {
  const list = read().filter(p => p.id !== payload.id);
  list.push(payload);
  write(list);
}

export function hasPendingSubmission(id: string) {
  return read().some(p => p.id === id);
}

/** Tarmoq xatosimi (server javob bergan xato emas)? */
export function isNetworkError(error: unknown) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const e = error as { name?: string } | null;
  return e instanceof TypeError || e?.name === 'AbortError';
}

let flushing: Promise<Record<string, SubmitResponse>> | null = null;

/**
 * Navbatdagi barcha natijalarni yuboradi. Muvaffaqiyatli yuborilganlarning server javoblarini
 * { [id]: javob } ko'rinishida qaytaradi. Tarmoq xatosida natija navbatda qoladi;
 * server rad etgan (4xx) natija qayta urinilmaydi.
 */
export function flushPendingSubmissions(): Promise<Record<string, SubmitResponse>> {
  if (flushing) return flushing;
  flushing = (async () => {
    const sent: Record<string, SubmitResponse> = {};
    for (const item of read()) {
      try {
        const res = await fetch(`${API_URL}/online-test-results`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
        if (res.ok) {
          sent[item.id] = await res.json().catch(() => ({}));
          write(read().filter(p => p.id !== item.id));
        } else if (res.status >= 400 && res.status < 500) {
          console.warn('[pendingSubmissions] Server natijani rad etdi:', item.id, res.status);
          write(read().filter(p => p.id !== item.id));
        }
      } catch {
        break; // Hali ham aloqa yo'q — keyingi safar
      }
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Ilova ishga tushganda bir marta chaqiriladi: navbatni yuboradi va 'online' hodisasini kuzatadi. */
export function startPendingSubmissionSync(onSent?: (count: number) => void) {
  const run = () =>
    flushPendingSubmissions().then(sent => {
      const count = Object.keys(sent).length;
      if (count > 0) onSent?.(count);
    });
  window.addEventListener('online', run);
  if (read().length > 0) run();
}
