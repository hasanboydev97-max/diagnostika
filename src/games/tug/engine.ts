/**
 * Arqon tortish: misollar, g'olibni aniqlash va kompyuter raqib.
 * Har to'g'ri javob arqonni bir qadam tortadi; WIN_LEAD qadam oldinga chiqqan yutadi.
 */

/** Serverdagi `winLead` bilan bir xil (server/sockets/gameRooms.js) */
export const WIN_LEAD = 5;
/** Serverdagi `raceMs` bilan bir xil */
export const DURATION = 90;

export type Op = '+' | '-' | '×' | '÷';

export interface TugLevel {
  level: number;
  name: string;
  detail: string;
  ops: Op[];
  /** Qo'shish/ayirishdagi eng katta son (yig'indi ham shundan oshmaydi) */
  max: number;
  /** Kompyuter bitta misolga o'rtacha qancha o'ylaydi (ms) va to'g'ri topish ehtimoli */
  botMs: number;
  botAccuracy: number;
}

export const LEVELS: TugLevel[] = [
  { level: 1, name: "10 ichida qo'shish", detail: '1-sinf', ops: ['+'], max: 10, botMs: 6500, botAccuracy: 0.8 },
  { level: 2, name: "20 ichida qo'shish va ayirish", detail: '1-2-sinf', ops: ['+', '-'], max: 20, botMs: 6000, botAccuracy: 0.85 },
  { level: 3, name: "100 ichida qo'shish va ayirish", detail: '2-3-sinf', ops: ['+', '-'], max: 100, botMs: 7000, botAccuracy: 0.9 },
  { level: 4, name: "Ko'paytirish jadvali", detail: '3-4-sinf', ops: ['×'], max: 100, botMs: 5000, botAccuracy: 0.9 },
  { level: 5, name: "To'rt amal", detail: '4-8-sinf', ops: ['+', '-', '×', '÷'], max: 100, botMs: 4500, botAccuracy: 0.92 },
];
export const levelOf = (n: number | undefined): TugLevel => LEVELS.find(l => l.level === n) ?? LEVELS[0];

export interface Question { text: string; answer: number; options: number[] }

type Rng = () => number;
const int = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

export function makeQuestion(level: number, rng: Rng, previous?: string): Question {
  const cfg = levelOf(level);
  let text = '';
  let answer = 0;
  // Bir xil misol ketma-ket chiqmasin
  for (let i = 0; i < 10; i++) {
    const op = cfg.ops[int(rng, 0, cfg.ops.length - 1)];
    let a: number;
    let b: number;
    if (op === '+') {
      answer = int(rng, 3, cfg.max);
      a = int(rng, 1, answer - 1);
      b = answer - a;
    } else if (op === '-') {
      a = int(rng, 3, cfg.max);
      b = int(rng, 1, a - 1);
      answer = a - b;
    } else {
      const x = int(rng, 2, 9);
      const y = int(rng, 2, 9);
      if (op === '×') { a = x; b = y; answer = x * y; } else { a = x * y; b = x; answer = y; }
    }
    text = `${a} ${op === '-' ? '−' : op} ${b}`;
    if (text !== previous) break;
  }

  // Chalg'ituvchi javoblar to'g'ri javobga yaqin: taxmin qilish oson bo'lmasin
  const near = (answer > 10 ? [1, -1, 2, -2, 10, -10] : [1, -1, 2, -2, 3]).map(d => answer + d).filter(n => n >= 0);
  const options = [answer];
  while (options.length < 4) options.push(near.splice(int(rng, 0, near.length - 1), 1)[0]);
  for (let i = options.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { text, answer, options };
}

/** 0 — chap, 1 — o'ng o'yinchi; null — o'yin davom etadi */
export function outcome(scores: readonly [number, number], timeUp: boolean): 0 | 1 | 'draw' | null {
  const lead = scores[0] - scores[1];
  if (lead >= WIN_LEAD) return 0;
  if (lead <= -WIN_LEAD) return 1;
  if (!timeUp) return null;
  return lead > 0 ? 0 : lead < 0 ? 1 : 'draw';
}

/** Kompyuterning keyingi javobigacha vaqt: o'rtachadan ±30% */
export const botDelay = (level: number, rng: Rng) => Math.round(levelOf(level).botMs * (0.7 + rng() * 0.6));

export const starsFor = (won: boolean, mistakes: number) => (!won ? 0 : mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1);
