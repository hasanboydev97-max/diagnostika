/**
 * Do'koncha: buyurtmalar, narxlar va qaytim hisobi.
 * O'quvchi sotuvchi: xaridlar narxini qo'shadi va mijoz bergan puldan qaytim beradi.
 */

export type ProductId = 'qalam' | 'daftar' | 'non' | 'suv' | 'muzqaymoq' | 'shokolad' | 'sut' | 'olma' | 'sharbat' | 'pomidor' | 'tarvuz' | 'koptok';

export interface Product {
  id: ProductId;
  name: string;
  /** Narx oralig'i, so'm */
  min: number;
  max: number;
  /** Bir nechta olinishi mumkin (5-daraja) */
  multi?: boolean;
}

export const PRODUCTS: Product[] = [
  { id: 'qalam', name: 'Qalam', min: 1000, max: 3000, multi: true },
  { id: 'daftar', name: 'Daftar', min: 2000, max: 6000, multi: true },
  { id: 'non', name: 'Non', min: 3000, max: 6000, multi: true },
  { id: 'suv', name: 'Suv', min: 2000, max: 5000, multi: true },
  { id: 'muzqaymoq', name: 'Muzqaymoq', min: 3000, max: 8000, multi: true },
  { id: 'shokolad', name: 'Shokolad', min: 5000, max: 12000, multi: true },
  { id: 'sut', name: 'Sut', min: 8000, max: 14000 },
  { id: 'olma', name: 'Olma', min: 7000, max: 15000 },
  { id: 'sharbat', name: 'Sharbat', min: 9000, max: 16000 },
  { id: 'pomidor', name: 'Pomidor', min: 6000, max: 15000 },
  { id: 'tarvuz', name: 'Tarvuz', min: 12000, max: 25000 },
  { id: 'koptok', name: 'Koptok', min: 20000, max: 40000 },
];
export const productById = (id: ProductId) => PRODUCTS.find(p => p.id === id)!;

/** Kassadagi pullar (so'm) */
export const MONEY = [500, 1000, 2000, 5000, 10000, 20000, 50000];
export const CUSTOMERS = 5;
export const LIVES = 3;

export interface ShopLevel {
  level: number;
  name: string;
  detail: string;
  /** Xaridlar soni */
  lines: [number, number];
  /** Narx qadami */
  step: number;
  /** Jami summaning chegarasi */
  maxTotal: number;
  /** Mijoz beradigan pullar */
  pays: number[];
  multi?: boolean;
  /** Qaytim uchun ayirish misoli ko'rsatiladi */
  helper?: boolean;
}

export const LEVELS: ShopLevel[] = [
  { level: 1, name: 'Birinchi mijozlar', detail: "Bitta xarid, 10 000 so'mgacha", lines: [1, 1], step: 1000, maxTotal: 9000, pays: [5000, 10000], helper: true },
  { level: 2, name: 'Ikkita xarid', detail: "Qo'shish va qaytim, 20 000 so'mgacha", lines: [2, 2], step: 1000, maxTotal: 19000, pays: [10000, 20000], helper: true },
  { level: 3, name: 'Gavjum kun', detail: "2-3 ta xarid, 50 000 so'mgacha", lines: [2, 3], step: 1000, maxTotal: 49000, pays: [20000, 50000] },
  { level: 4, name: 'Mayda pul', detail: "500 so'mlik narxlar", lines: [2, 3], step: 500, maxTotal: 49500, pays: [20000, 50000] },
  { level: 5, name: 'Katta savdo', detail: "Bir nechtadan xarid, 100 000 so'mgacha", lines: [2, 3], step: 500, maxTotal: 99000, pays: [50000, 100000], multi: true },
];
export const levelOf = (n: number) => LEVELS.find(l => l.level === n) ?? LEVELS[0];

export interface Line { product: ProductId; price: number; qty: number }
export interface Order {
  lines: Line[];
  total: number;
  paid: number;
  change: number;
  /** Jami summa variantlari (bitta xaridda so'ralmaydi) */
  options: number[];
}

type Rng = () => number;
const int = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
function shuffle<T>(list: T[], rng: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = int(rng, 0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const totalOf = (lines: Line[]) => lines.reduce((s, l) => s + l.price * l.qty, 0);

export function makeOrder(level: number, rng: Rng): Order {
  const cfg = levelOf(level);
  let lines: Line[] = [];
  let total = 0;
  // Chegaraga sig'adigan savat chiqquncha qayta teriladi
  for (let guard = 0; guard < 200; guard++) {
    const count = int(rng, cfg.lines[0], cfg.lines[1]);
    lines = shuffle(PRODUCTS.filter(p => p.min <= cfg.maxTotal), rng).slice(0, count).map(p => ({
      product: p.id,
      price: Math.min(cfg.maxTotal, int(rng, p.min / cfg.step, p.max / cfg.step) * cfg.step),
      qty: cfg.multi && p.multi ? int(rng, 2, 3) : 1,
    }));
    total = totalOf(lines);
    if (total <= cfg.maxTotal) break;
  }
  if (total > cfg.maxTotal) { lines = [{ product: 'non', price: 4000, qty: 1 }, { product: 'suv', price: 3000, qty: 1 }].slice(0, cfg.lines[1]) as Line[]; total = totalOf(lines); }

  const paid = cfg.pays.find(p => p > total)!;
  const near = shuffle([cfg.step, -cfg.step, 2000, -2000, 10000, -10000, 3000].filter((d, i, a) => a.indexOf(d) === i).map(d => total + d).filter(n => n > 0), rng);
  return { lines, total, paid, change: paid - total, options: shuffle([total, ...near.slice(0, 3)], rng) };
}

/** Kassada shu buyurtmaga kerak bo'ladigan pullar */
export const drawerFor = (order: Order, level: number) => MONEY.filter(m => m >= levelOf(level).step && m < order.paid);

/** Qaytimni eng kam pul bilan yig'ish (to'g'ri javobni ko'rsatish uchun) */
export function bestChange(amount: number): number[] {
  const out: number[] = [];
  for (const m of [...MONEY].reverse()) while (amount >= m) { out.push(m); amount -= m; }
  return out;
}

export const starsFor = (mistakes: number) => (mistakes === 0 ? 3 : mistakes === 1 ? 2 : mistakes < LIVES ? 1 : 0);

/** 12500 → «12 500» */
export const som = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
