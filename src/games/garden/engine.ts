/**
 * Bog'bon: o'simliklar, ob-havo va parvarish qoidalari.
 * O'quvchi har kuni namlikni yashil oraliqqa keltiradi, soya beradi, begona o't va zararkunandani oladi.
 */

export type PlantKind = 'kungaboqar' | 'lola' | 'pomidor' | 'kaktus' | 'paporotnik' | 'binafsha';
export type Weather = 'quyosh' | 'bulut' | 'yomgir' | 'jazirama';
export type Bug = 'qurt' | 'xonqizi';
export type Problem = 'dry' | 'wet' | 'burn' | 'dark' | 'weeds' | 'pest';

export interface Plant {
  kind: PlantKind;
  name: string;
  light: 'quyosh' | 'soya';
  /** Kerakli namlik oralig'i, foiz */
  zone: [number, number];
  fact: string;
}

export const PLANTS: Record<PlantKind, Plant> = {
  kungaboqar: { kind: 'kungaboqar', name: 'Kungaboqar', light: 'quyosh', zone: [45, 70], fact: "Yosh kungaboqar kun bo'yi quyoshga qarab buriladi." },
  lola: { kind: 'lola', name: 'Lola', light: 'quyosh', zone: [40, 65], fact: "Lola piyozchadan o'sadi va bahorda gullaydi." },
  pomidor: { kind: 'pomidor', name: 'Pomidor', light: 'quyosh', zone: [55, 80], fact: 'Botanikada pomidor rezavor meva hisoblanadi.' },
  kaktus: { kind: 'kaktus', name: 'Kaktus', light: 'quyosh', zone: [10, 32], fact: 'Kaktus suvni poyasida saqlaydi, tikanlari esa uning barglaridir.' },
  paporotnik: { kind: 'paporotnik', name: 'Paporotnik', light: 'soya', zone: [65, 90], fact: "Paporotnik gullamaydi: u urug' bilan emas, spora bilan ko'payadi." },
  binafsha: { kind: 'binafsha', name: 'Binafsha', light: 'soya', zone: [45, 70], fact: "Binafsha o'rmonda, daraxtlar soyasida yaxshi o'sadi." },
};

export const WEATHER: Record<Weather, { name: string; hint: string }> = {
  quyosh: { name: 'Quyoshli kun', hint: 'Soya sevadigan gullarga soyabon kerak' },
  bulut: { name: 'Bulutli kun', hint: "Quyosh kuydirmaydi" },
  yomgir: { name: "Yomg'ir yog'adi", hint: "Yomg'ir tuproqni yana ho'llaydi, soyabon undan to'sadi" },
  jazirama: { name: 'Jazirama issiq', hint: "Issiqda suv tez bug'lanadi" },
};

export const LIVES = 3;
/** Leyka bir soniyada qo'shadigan namlik */
export const POUR_RATE = 24;

export interface GardenLevel {
  level: number;
  name: string;
  detail: string;
  /** Ekiladigan o'simliklar; berilmasa — uchta tasodifiy */
  plants?: PlantKind[];
  days: number;
  weather: Weather[];
  shade?: boolean;
  weeds?: boolean;
  bugs?: Bug[];
  /** Ob-havodan keyingi namlik oldindan ko'rsatiladi */
  forecast?: boolean;
}

export const LEVELS: GardenLevel[] = [
  { level: 1, name: "Birinchi urug'", detail: "Suvni me'yorida quying", plants: ['kungaboqar'], days: 4, weather: ['quyosh', 'bulut'] },
  { level: 2, name: "Ikki xil qo'shni", detail: "Lola ko'proq, kaktus oz suv ichadi", plants: ['lola', 'kaktus'], days: 4, weather: ['quyosh', 'bulut'], weeds: true },
  { level: 3, name: 'Soya va quyosh', detail: 'Soyabon va zararkunandalar', plants: ['paporotnik', 'pomidor'], days: 4, weather: ['quyosh', 'quyosh', 'bulut'], shade: true, weeds: true, bugs: ['qurt'] },
  { level: 4, name: "Yomg'ir va jazirama", detail: "Ob-havoga qarab suv quying", plants: ['lola', 'kaktus', 'binafsha'], days: 5, weather: ['yomgir', 'jazirama', 'quyosh'], shade: true, weeds: true, bugs: ['qurt', 'xonqizi'], forecast: true },
  { level: 5, name: "Bog' ustasi", detail: "3 xil o'simlik, namlikni o'zingiz chamalaysiz", days: 5, weather: ['yomgir', 'jazirama', 'quyosh', 'bulut'], shade: true, weeds: true, bugs: ['qurt', 'xonqizi'] },
];
export const levelOf = (n: number) => LEVELS.find(l => l.level === n) ?? LEVELS[0];

export interface Plot { moisture: number; shade: boolean; weeds: number; bug: Bug | null }
export interface Day { weather: Weather; plots: Plot[] }

type Rng = () => number;
const int = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));
const pick = <T,>(list: T[], rng: Rng) => list[int(rng, 0, list.length - 1)];

export function choosePlants(level: number, rng: Rng): PlantKind[] {
  const fixed = levelOf(level).plants;
  if (fixed) return [...fixed];
  // Kamida bittasi soya sevadi, qolganlari quyosh sevadi — soyabon har o'yinda kerak bo'ladi
  const sun = (Object.keys(PLANTS) as PlantKind[]).filter(k => PLANTS[k].light === 'quyosh');
  const first = sun.splice(int(rng, 0, sun.length - 1), 1)[0];
  return [first, pick<PlantKind>(['paporotnik', 'binafsha'], rng), pick(sun, rng)];
}

/** Tong: ob-havo, tuproq namligi, begona o't va hasharotlar. `prev` — kechagi ob-havo, ketma-ket takrorlanmaydi */
export function makeDay(level: number, kinds: PlantKind[], rng: Rng, prev?: Weather): Day {
  const cfg = levelOf(level);
  const choices = cfg.weather.filter(w => w !== prev);
  const weather = pick(choices.length ? choices : cfg.weather, rng);
  return {
    weather,
    plots: kinds.map(k => {
      const [lo, hi] = PLANTS[k].zone;
      // Kaktusga ba'zan umuman suv kerak emas
      const enough = k === 'kaktus' && rng() < 0.5;
      const moisture = enough ? int(rng, lo + 3, hi - 6) : int(rng, Math.max(3, lo - 33), lo - 7);
      return {
        moisture, shade: false,
        weeds: cfg.weeds && rng() < 0.45 ? int(rng, 1, 2) : 0,
        bug: cfg.bugs && rng() < 0.4 ? pick(cfg.bugs, rng) : null,
      };
    }),
  };
}

/** Kun oxiridagi namlik: yomg'ir qo'shadi (soyabon to'sadi), jazirama quritadi (soyada kamroq) */
export function moistureAfter(moisture: number, shade: boolean, weather: Weather): number {
  const d = weather === 'yomgir' ? (shade ? 0 : 30) : weather === 'jazirama' ? (shade ? -10 : -25) : 0;
  return Math.max(0, Math.min(100, moisture + d));
}

/** O'simlik kunni yaxshi o'tkazdimi; bo'sh ro'yxat — hammasi joyida */
export function problemsOf(kind: PlantKind, plot: Plot, weather: Weather): Problem[] {
  const p = PLANTS[kind];
  const out: Problem[] = [];
  const m = moistureAfter(plot.moisture, plot.shade, weather);
  if (m < p.zone[0]) out.push('dry');
  if (m > p.zone[1]) out.push('wet');
  const sunny = weather === 'quyosh' || weather === 'jazirama';
  if (sunny && p.light === 'soya' && !plot.shade) out.push('burn');
  if (sunny && p.light === 'quyosh' && plot.shade) out.push('dark');
  if (plot.weeds > 0) out.push('weeds');
  if (plot.bug === 'qurt') out.push('pest');
  return out;
}

export function explain(problem: Problem, weather: Weather): string {
  switch (problem) {
    case 'dry': return weather === 'jazirama' ? "suv yetmadi, issiqda namlik bug'lanib ketdi" : 'suv yetmadi';
    case 'wet': return weather === 'yomgir' ? "suv ko'payib ketdi, yomg'ir ham qo'shildi" : "suv ko'p quyildi, ildizi nafas ololmadi";
    case 'burn': return 'quyoshda kuydi, unga soya kerak edi';
    case 'dark': return "soyabon tagida yorug'lik yetmadi";
    case 'weeds': return "begona o't oziq va suvini tortib oldi";
    case 'pest': return 'qurt barglarini yedi';
  }
}

export const starsFor = (mistakes: number) => (mistakes === 0 ? 3 : mistakes === 1 ? 2 : mistakes < LIVES ? 1 : 0);
