/**
 * «Penalti» o'yini mantig'i (sahna va UI dan alohida, test qilinadi).
 * Savolning 4 javobi darvozaning 4 burchagida turadi: o'quvchi to'g'ri javob turgan burchakka zarba beradi.
 * To'g'ri javob — darvozabon boshqa tomonga sakraydi (gol); noto'g'ri — o'sha burchakka sakrab ushlaydi.
 */
import { UZBEK_QUESTION_BANK } from '../../services/openTriviaService';

export type Corner = 0 | 1 | 2 | 3; // 0 chap-yuqori, 1 o'ng-yuqori, 2 chap-past, 3 o'ng-past
export const CORNERS: Corner[] = [0, 1, 2, 3];
export const CORNER_NAMES = ['Chap yuqori', "O'ng yuqori", 'Chap past', "O'ng past"] as const;

export type Topic = 'math' | 'science' | 'geography' | 'history' | 'general';
export type Level = 1 | 2 | 3;

export interface PenaltyQuestion {
  id: string;
  text: string;
  options: string[]; // aynan 4 ta, burchaklar tartibida
  answer: Corner;    // to'g'ri javob turgan burchak
  subject: string;
  topic: string;
}

export const KICKS = 10;
export const KICK_SECONDS = 20;
/** Server reytingi bilan bir xil formula (server/config/games.js: base 100, step 20) */
export const goalPoints = (streakBefore: number) => 100 + 20 * streakBefore;

export type Rng = () => number;
const int = (rnd: Rng, min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const shuffle = <T,>(arr: T[], rnd: Rng) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** To'g'ri javobga o'xshash, lekin har xil 3 ta noto'g'ri son */
function numericOptions(answer: number, rnd: Rng): number[] {
  const set = new Set<number>([answer]);
  const near = [1, -1, 2, -2, 10, -10, 5, -5, answer, -Math.round(answer / 2)];
  let guard = 0;
  while (set.size < 4 && guard++ < 60) {
    const d = near[int(rnd, 0, near.length - 1)] || int(rnd, 3, 9);
    const v = answer + d;
    if (v !== answer && Number.isFinite(v)) set.add(v);
  }
  while (set.size < 4) set.add(answer + set.size * 3);
  return [...set];
}

export function makeMathQuestion(level: Level, rnd: Rng, id = 'm'): PenaltyQuestion {
  let text = '', answer = 0, topic = '';
  const kind = int(rnd, 0, 2);
  if (level === 1) {
    if (kind === 0) { const a = int(rnd, 12, 89), b = int(rnd, 11, 59); text = `${a} + ${b} = ?`; answer = a + b; topic = "Qo'shish"; }
    else if (kind === 1) { const a = int(rnd, 40, 99), b = int(rnd, 11, a - 5); text = `${a} − ${b} = ?`; answer = a - b; topic = 'Ayirish'; }
    else { const a = int(rnd, 3, 9), b = int(rnd, 3, 9); text = `${a} × ${b} = ?`; answer = a * b; topic = "Ko'paytirish jadvali"; }
  } else if (level === 2) {
    if (kind === 0) { const p = [10, 20, 25, 50][int(rnd, 0, 3)], base = [40, 60, 80, 120, 200][int(rnd, 0, 4)]; text = `${base} ning ${p}% i nechaga teng?`; answer = (base * p) / 100; topic = 'Foiz'; }
    else if (kind === 1) { const x = int(rnd, 3, 19), a = int(rnd, 4, 25); text = `x + ${a} = ${x + a}. x = ?`; answer = x; topic = 'Tenglama'; }
    else { const b = int(rnd, 3, 12), q = int(rnd, 4, 15); text = `${b * q} : ${b} = ?`; answer = q; topic = "Bo'lish"; }
  } else {
    if (kind === 0) { const n = int(rnd, 11, 19); text = `${n}² = ?`; answer = n * n; topic = 'Daraja'; }
    else if (kind === 1) { const x = int(rnd, 2, 12), a = int(rnd, 2, 7), b = int(rnd, 1, 20); text = `${a}x + ${b} = ${a * x + b}. x = ?`; answer = x; topic = 'Chiziqli tenglama'; }
    else { const n = int(rnd, 4, 15); text = `√${n * n} = ?`; answer = n; topic = 'Kvadrat ildiz'; }
  }
  const options = shuffle(numericOptions(answer, rnd), rnd);
  return { id, text, options: options.map(String), answer: options.indexOf(answer) as Corner, subject: 'Matematika', topic };
}

const TOPIC_SUBJECT: Record<Exclude<Topic, 'math'>, string> = {
  science: 'Tabiiy fanlar', geography: 'Geografiya', history: 'Tarix', general: 'Umumiy bilim',
};

export function makeTriviaQuestions(topic: Exclude<Topic, 'math'>, count: number, rnd: Rng): PenaltyQuestion[] {
  const pool = (UZBEK_QUESTION_BANK[topic] || UZBEK_QUESTION_BANK.general).filter(q => q.options?.length === 4 && q.options.includes(q.correctAnswer));
  return shuffle(pool, rnd).slice(0, count).map(q => {
    const options = shuffle(q.options, rnd);
    return { id: q.id, text: q.question, options, answer: options.indexOf(q.correctAnswer) as Corner, subject: TOPIC_SUBJECT[topic], topic: q.category || TOPIC_SUBJECT[topic] };
  });
}

export function makeRound(topic: Topic, level: Level, rnd: Rng = Math.random): PenaltyQuestion[] {
  if (topic === 'math') return Array.from({ length: KICKS }, (_, i) => makeMathQuestion(level, rnd, `m${i}`));
  const qs = makeTriviaQuestions(topic, KICKS, rnd);
  // Bankda savol kam bo'lsa — matematika bilan to'ldiramiz
  while (qs.length < KICKS) qs.push(makeMathQuestion(level, rnd, `m${qs.length}`));
  return qs;
}

/**
 * Darvozabon qayerga sakraydi: to'g'ri javobda — zarbadan boshqa burchakka (gol),
 * noto'g'ri javobda — zarba ketgan burchakka (ushlaydi). Vaqt tugasa (chosen = null) — markazda turadi.
 */
export function keeperDive(chosen: Corner | null, correct: boolean, rnd: Rng = Math.random): Corner | 'center' {
  if (chosen === null) return 'center';
  if (!correct) return chosen;
  const others = CORNERS.filter(c => c !== chosen);
  // Ko'pincha qarama-qarshi tomonga (dramatik), ba'zan yonidagi burchakka
  const opposite = ((chosen % 2 === 0 ? chosen + 1 : chosen - 1)) as Corner;
  return rnd() < 0.6 ? opposite : others[int(rnd, 0, others.length - 1)];
}

export const starsFor = (goals: number) => (goals >= 9 ? 3 : goals >= 7 ? 2 : goals >= 5 ? 1 : 0);
