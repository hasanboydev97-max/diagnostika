/**
 * O'quv yo'li (sarguzasht xaritasi): o'yinlar bosqichma-bosqich ochiladi.
 * Bosqich yo'ldan boshlanganda «faol» deb belgilanadi; o'yin tugagach finishStage() yulduzlarni yozadi,
 * keyingi bosqichni ochadi va natija oynasi uchun hodisa yuboradi. Progress shu qurilmada saqlanadi.
 */

export interface Section { id: number; title: string; note: string; color: string; lip: string; soft: string }
export interface Stage {
  id: number;
  section: number;
  gameId: string;
  route: string;
  /** Bosqich maqsadi — o'quvchiga ko'rinadigan matn */
  goal: string;
  /** Ballga qarab yulduz beriladigan o'yinlar uchun: 1, 2, 3 yulduz chegaralari */
  scoreStars?: [number, number, number];
}

export const SECTIONS: Section[] = [
  { id: 1, title: 'Birinchi qadamlar', note: "So'z, son va bayroqlar", color: '#1F3A93', lip: '#14275F', soft: '#E8EDFA' },
  { id: 2, title: 'Bilim sinovi', note: 'Tezlik, aniqlik va mantiq', color: '#1E7A46', lip: '#13512E', soft: '#E6F4EC' },
  { id: 3, title: "Ustalar yo'li", note: '3D o\'yinlar va strategiya', color: '#B4501E', lip: '#7A3312', soft: '#FBEDE4' },
];

export const STAGES: Stage[] = [
  { id: 1, section: 1, gameId: 'english-words', route: '/games/english-words', goal: "Jonlarni saqlab o'yinni tugating" },
  { id: 2, section: 1, gameId: 'math-ninja', route: '/games/math-ninja', goal: "Istalgan bosqichni yutib chiqing" },
  { id: 3, section: 1, gameId: 'flag-quiz', route: '/games/flag-quiz', goal: "Istalgan bosqichni yutib chiqing" },
  { id: 4, section: 1, gameId: 'match-master', route: '/games/match-master', goal: "Kamida 200 ball to'plang", scoreStars: [200, 450, 800] },
  { id: 5, section: 1, gameId: 'russian-words', route: '/games/russian-words', goal: "Jonlarni saqlab o'yinni tugating" },
  { id: 6, section: 2, gameId: 'spelling-bee', route: '/games/spelling-bee', goal: "Istalgan bosqichni yutib chiqing" },
  { id: 7, section: 2, gameId: 'word-blast', route: '/games/word-blast', goal: "Kamida 150 ball to'plang", scoreStars: [150, 400, 800] },
  { id: 8, section: 2, gameId: 'global-trivia', route: '/games/global-trivia', goal: "Istalgan bosqichni yutib chiqing" },
  { id: 9, section: 2, gameId: 'formula-chain', route: '/games/formula-chain', goal: "Kamida 300 ball to'plang", scoreStars: [300, 600, 1000] },
  { id: 10, section: 2, gameId: 'penalty', route: '/games/penalty', goal: '10 ta zarbadan kamida 5 ta gol uring' },
  { id: 11, section: 3, gameId: 'globe-pin', route: '/games/globe-pin', goal: "Kamida 3500 ball to'plang" },
  { id: 12, section: 3, gameId: 'mistake-inspector', route: '/games/mistake-inspector', goal: "Kamida 200 ball to'plang", scoreStars: [200, 450, 800] },
  { id: 13, section: 3, gameId: 'pc-build', route: '/games/pc-build', goal: "Kompyuterni 6 tadan kam xato bilan yig'ing" },
  { id: 14, section: 3, gameId: 'shashka', route: '/games/shashka', goal: "Sun'iy intellektni yuting" },
  { id: 15, section: 3, gameId: 'chess-puzzle', route: '/games/chess-puzzle', goal: 'Bitta shaxmat masalasini yeching' },
  // Yangi o'yinlar oxiriga qo'shiladi: raqamlar surilsa, saqlangan yulduzlar boshqa o'yinga o'tib ketadi
  { id: 16, section: 3, gameId: 'arqon-tortish', route: '/games/arqon-tortish', goal: 'Arqon tortishda kompyuterni yuting' },
  { id: 17, section: 3, gameId: 'dokoncha', route: '/games/dokoncha', goal: "5 ta mijozga to'g'ri qaytim bering" },
  { id: 18, section: 3, gameId: 'bogbon', route: '/games/bogbon', goal: "Bog'ni gullaguncha parvarish qiling" },
];

export interface Progress {
  /** Ochiq eng katta bosqich raqami */
  unlocked: number;
  stars: Record<number, number>;
}

const PROGRESS_KEY = 'hb_game_journey_progress';
const ACTIVE_KEY = 'hb_journey_active_stage';
const DAYS_KEY = 'hb_journey_play_days';
export const STAGE_EVENT = 'hb:stage-finished';

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    let unlocked = Math.min(STAGES.length, Math.max(1, Number(raw.unlockedLevel ?? raw.unlocked) || 1));
    const stars: Record<number, number> = {};
    for (const [k, v] of Object.entries(raw.levelStars ?? raw.stars ?? {})) {
      const n = Number(v);
      if (Number(k) >= 1 && Number(k) <= STAGES.length && n >= 0) stars[Number(k)] = Math.min(3, n);
    }
    // Yo'lni tugatgan o'quvchiga keyin qo'shilgan bosqich ham ochiladi
    while (unlocked < STAGES.length && stars[unlocked] > 0) unlocked++;
    return { unlocked, stars };
  } catch {
    return { unlocked: 1, stars: {} };
  }
}

function saveProgress(p: Progress) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ unlockedLevel: p.unlocked, levelStars: p.stars })); } catch { /* xotira yopiq */ }
}

export const totalStars = (p: Progress) => Object.values(p.stars).reduce((a, b) => a + b, 0);
export const stageById = (id: number) => STAGES.find(s => s.id === id);

/** Yo'ldan o'yinga o'tishdan oldin chaqiriladi */
export function startStage(id: number) {
  try { sessionStorage.setItem(ACTIVE_KEY, String(id)); } catch { /* yopiq */ }
}
export function activeStage(): Stage | undefined {
  try { return stageById(Number(sessionStorage.getItem(ACTIVE_KEY))); } catch { return undefined; }
}
export function clearActiveStage() {
  try { sessionStorage.removeItem(ACTIVE_KEY); } catch { /* yopiq */ }
}

/** Ball bo'yicha yulduz (scoreStars bo'lgan bosqichlar uchun) */
export function starsFromScore(gameId: string, score: number): number {
  const s = STAGES.find(x => x.gameId === gameId)?.scoreStars;
  if (!s) return score > 0 ? 1 : 0;
  return score >= s[2] ? 3 : score >= s[1] ? 2 : score >= s[0] ? 1 : 0;
}

// ── Kunlik seriya ──────────────────────────────────────────────

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function loadDays(): string[] {
  try { return JSON.parse(localStorage.getItem(DAYS_KEY) || '[]'); } catch { return []; }
}

/** Bugun o'ynaldi deb belgilash */
export function markPlayedToday(now = new Date()) {
  const days = loadDays();
  const today = dayKey(now);
  if (days.includes(today)) return;
  try { localStorage.setItem(DAYS_KEY, JSON.stringify([...days, today].slice(-60))); } catch { /* yopiq */ }
}

/** Ketma-ket o'ynalgan kunlar: bugun yoki kecha bilan tugashi kerak */
export function streakDays(now = new Date(), days = loadDays()): number {
  const set = new Set(days);
  const d = new Date(now);
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
export const playedToday = (now = new Date()) => loadDays().includes(dayKey(now));

// ── Bosqichni yakunlash ────────────────────────────────────────

export interface StageResult {
  stage: Stage;
  stars: number;
  /** Shu urinishda yangi bosqich ochildimi */
  unlockedNext: boolean;
  next?: Stage;
  progress: Progress;
}

/** Sof hisob: progressga natijani qo'shadi (test qilinadi) */
export function applyResult(p: Progress, stage: Stage, stars: number): { progress: Progress; unlockedNext: boolean } {
  const s = Math.max(0, Math.min(3, Math.round(stars)));
  const best = Math.max(p.stars[stage.id] || 0, s);
  const canOpen = s >= 1 && stage.id >= p.unlocked && stage.id < STAGES.length;
  return {
    progress: { unlocked: canOpen ? stage.id + 1 : p.unlocked, stars: s > 0 || p.stars[stage.id] ? { ...p.stars, [stage.id]: best } : p.stars },
    unlockedNext: canOpen,
  };
}

/**
 * O'yin tugaganda chaqiriladi. O'yin yo'ldan boshlangan bo'lsa (faol bosqich shu o'yin) —
 * natija yoziladi va natija oynasi ochiladi. Boshqa holatda faqat kunlik seriya belgilanadi.
 */
export function finishStage(gameId: string, stars: number): StageResult | null {
  markPlayedToday();
  const stage = activeStage();
  if (!stage || stage.gameId !== gameId) return null;
  const { progress, unlockedNext } = applyResult(loadProgress(), stage, stars);
  saveProgress(progress);
  if (stars >= 1) clearActiveStage(); // yiqilsa — qayta urinish ham shu bosqichga hisoblanadi
  const result: StageResult = { stage, stars, unlockedNext, next: stageById(stage.id + 1), progress };
  window.dispatchEvent(new CustomEvent<StageResult>(STAGE_EVENT, { detail: result }));
  return result;
}
