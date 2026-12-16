/**
 * «Globusda toping» mantig'i (sahna va UI dan alohida, test qilinadi).
 * O'quvchi shahar yoki tabiat obyektini globusda pin bilan belgilaydi; ball masofaga qarab beriladi.
 */

export type GlobeTopic = 'capitals' | 'nature' | 'mixed';
export type Level = 1 | 2 | 3;

export interface Place {
  id: string;
  name: string;
  /** Savol ostidagi izoh: davlat yoki qisqa tavsif */
  hint: string;
  lat: number;
  lon: number;
  kind: 'capital' | 'nature';
  /** 1 — taniqli, 3 — qiyin */
  level: Level;
}

const cap = (id: string, name: string, country: string, lat: number, lon: number, level: Level): Place =>
  ({ id, name, hint: `${country} poytaxti`, lat, lon, kind: 'capital', level });
const nat = (id: string, name: string, hint: string, lat: number, lon: number, level: Level): Place =>
  ({ id, name, hint, lat, lon, kind: 'nature', level });

export const PLACES: Place[] = [
  cap('tashkent', 'Toshkent', "O'zbekiston", 41.30, 69.24, 1),
  cap('moscow', 'Moskva', 'Rossiya', 55.76, 37.62, 1),
  cap('london', 'London', 'Buyuk Britaniya', 51.51, -0.13, 1),
  cap('paris', 'Parij', 'Fransiya', 48.86, 2.35, 1),
  cap('berlin', 'Berlin', 'Germaniya', 52.52, 13.40, 1),
  cap('rome', 'Rim', 'Italiya', 41.90, 12.50, 1),
  cap('madrid', 'Madrid', 'Ispaniya', 40.42, -3.70, 1),
  cap('ankara', 'Anqara', 'Turkiya', 39.93, 32.86, 2),
  cap('cairo', 'Qohira', 'Misr', 30.04, 31.24, 1),
  cap('nairobi', 'Nayrobi', 'Keniya', -1.29, 36.82, 2),
  cap('pretoria', 'Pretoriya', 'Janubiy Afrika Respublikasi', -25.75, 28.19, 3),
  cap('abuja', 'Abuja', 'Nigeriya', 9.06, 7.49, 3),
  cap('tokyo', 'Tokio', 'Yaponiya', 35.68, 139.69, 1),
  cap('beijing', 'Pekin', 'Xitoy', 39.90, 116.40, 1),
  cap('seoul', 'Seul', 'Janubiy Koreya', 37.57, 126.98, 2),
  cap('delhi', 'Nyu-Dehli', 'Hindiston', 28.61, 77.21, 1),
  cap('islamabad', 'Islomobod', 'Pokiston', 33.68, 73.05, 2),
  cap('tehran', 'Tehron', 'Eron', 35.69, 51.39, 2),
  cap('baghdad', "Bag'dod", 'Iroq', 33.31, 44.37, 2),
  cap('riyadh', 'Ar-Riyod', 'Saudiya Arabistoni', 24.71, 46.68, 2),
  cap('astana', 'Astana', "Qozog'iston", 51.17, 71.45, 1),
  cap('bishkek', 'Bishkek', "Qirg'iziston", 42.87, 74.59, 1),
  cap('dushanbe', 'Dushanbe', 'Tojikiston', 38.56, 68.79, 1),
  cap('ashgabat', 'Ashxobod', 'Turkmaniston', 37.95, 58.38, 2),
  cap('kabul', 'Kobul', "Afg'oniston", 34.53, 69.17, 2),
  cap('jakarta', 'Jakarta', 'Indoneziya', -6.21, 106.85, 2),
  cap('canberra', 'Kanberra', 'Avstraliya', -35.28, 149.13, 2),
  cap('wellington', 'Vellington', 'Yangi Zelandiya', -41.29, 174.78, 3),
  cap('washington', 'Vashington', "Amerika Qo'shma Shtatlari", 38.91, -77.04, 1),
  cap('ottawa', 'Ottava', 'Kanada', 45.42, -75.70, 2),
  cap('mexico', 'Mexiko', 'Meksika', 19.43, -99.13, 2),
  cap('brasilia', 'Braziliya', 'Braziliya', -15.79, -47.88, 2),
  cap('buenosaires', 'Buenos-Ayres', 'Argentina', -34.60, -58.38, 2),
  cap('lima', 'Lima', 'Peru', -12.05, -77.04, 3),
  cap('bogota', 'Bogota', 'Kolumbiya', 4.71, -74.07, 3),
  cap('santiago', 'Santyago', 'Chili', -33.45, -70.67, 3),
  cap('havana', 'Gavana', 'Kuba', 23.11, -82.37, 3),
  cap('reykjavik', 'Reykyavik', 'Islandiya', 64.15, -21.94, 3),
  cap('oslo', 'Oslo', 'Norvegiya', 59.91, 10.75, 2),
  cap('athens', 'Afina', 'Gretsiya', 37.98, 23.73, 2),
  cap('kyiv', 'Kiyev', 'Ukraina', 50.45, 30.52, 2),
  cap('bangkok', 'Bangkok', 'Tailand', 13.76, 100.50, 2),
  cap('hanoi', 'Xanoy', "Vyetnam", 21.03, 105.85, 3),
  cap('manila', 'Manila', 'Filippin', 14.60, 120.98, 3),
  cap('addisababa', 'Addis-Abeba', 'Efiopiya', 9.03, 38.74, 3),
  cap('kinshasa', 'Kinshasa', 'Kongo Demokratik Respublikasi', -4.44, 15.27, 3),
  cap('rabat', 'Rabot', 'Marokash', 34.02, -6.84, 3),
  cap('dakar', 'Dakar', 'Senegal', 14.72, -17.47, 3),
  cap('ulaanbaatar', 'Ulan-Bator', "Mo'g'uliston", 47.89, 106.91, 2),

  nat('everest', 'Everest', "Dunyodagi eng baland cho'qqi, 8849 m", 27.99, 86.93, 1),
  nat('kilimanjaro', 'Kilimanjaro', "Afrikaning eng baland tog'i", -3.07, 37.35, 1),
  nat('niagara', 'Niagara sharsharasi', 'AQSh va Kanada chegarasida', 43.08, -79.07, 2),
  nat('victoria', 'Viktoriya sharsharasi', 'Zambezi daryosida', -17.92, 25.86, 3),
  nat('baikal', "Baykal ko'li", "Dunyodagi eng chuqur ko'l", 53.50, 108.00, 1),
  nat('aral', 'Orol dengizi', "O'zbekiston va Qozog'iston orasida", 45.00, 60.00, 1),
  nat('amazon', 'Amazonka quyilishi', 'Amazonka okeanga quyiladigan joy', 0.00, -50.00, 1),
  nat('nile', 'Nil deltasi', "Nil O'rta dengizga quyiladigan joy", 31.00, 31.00, 1),
  nat('sahara', 'Sahroi Kabir', "Dunyodagi eng katta issiq cho'l, markazi", 23.00, 12.00, 1),
  nat('reef', "Katta to'siq rifi", "Dunyodagi eng katta marjon rifi", -18.30, 147.70, 2),
  nat('grandcanyon', 'Katta kanyon', 'Kolorado daryosi vodiysi', 36.10, -112.10, 3),
  nat('fuji', 'Fudziyama', "Yaponiyaning eng baland vulqoni", 35.36, 138.73, 2),
  nat('elbrus', 'Elbrus', "Yevropaning eng baland cho'qqisi", 43.35, 42.44, 3),
  nat('montblanc', 'Monblan', "Alp tog'larining eng baland cho'qqisi", 45.83, 6.86, 3),
  nat('caspian', 'Kaspiy dengizi', "Dunyodagi eng katta ko'l", 42.00, 51.00, 1),
  nat('deadsea', "O'lik dengiz", 'Quruqlikdagi eng past nuqta', 31.50, 35.50, 3),
  nat('gibraltar', "Gibraltar bo'g'ozi", 'Atlantika va O\'rta dengizni tutashtiradi', 35.97, -5.50, 2),
  nat('panama', 'Panama kanali', 'Atlantika va Tinch okeanini tutashtiradi', 9.08, -79.68, 2),
  nat('mariana', "Mariana botig'i", 'Okeanning eng chuqur joyi', 11.35, 142.20, 3),
  nat('somoni', "Ismoil Somoniy cho'qqisi", "Pomir tog'lari, Tojikiston", 38.94, 72.02, 3),
  nat('madagascar', 'Madagaskar', 'Afrika yonidagi katta orol', -19.00, 46.70, 1),
  nat('greenland', 'Grenlandiya', 'Dunyodagi eng katta orol', 72.00, -40.00, 1),
  nat('bosporus', "Bosfor bo'g'ozi", 'Yevropa va Osiyoni ajratadi', 41.12, 29.07, 2),
];

export const ROUNDS = 10;
export const ROUND_SECONDS = 35;
/** Server reytingi bilan bir xil: server/config/games.js (base 1000, step 0) */
export const MAX_ROUND_POINTS = 1000;

const R_EARTH = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Ikki nuqta orasidagi masofa, km (gaversinus formulasi) */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 75 km gacha — to'liq ball, keyin masofa oshgani sari kamayadi (1500 km da ~400, 5000 km da ~40) */
export function pointsFor(km: number | null): number {
  if (km === null) return 0;
  if (km <= 75) return MAX_ROUND_POINTS;
  return Math.round(MAX_ROUND_POINTS * Math.exp(-(km - 75) / 1600));
}

export function verdict(km: number | null): string {
  if (km === null) return 'Pin qo\'yilmadi';
  if (km <= 75) return 'Aniq topdingiz';
  if (km <= 500) return 'Juda yaqin';
  if (km <= 1500) return 'Yaqin';
  if (km <= 4000) return 'Uzoqroq';
  return 'Juda uzoq';
}

export const formatKm = (km: number) => `${Math.round(km).toLocaleString('ru-RU').replace(/ /g, ' ')} km`;

export type Rng = () => number;
const shuffle = <T,>(arr: T[], rnd: Rng) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** O'yin uchun 10 ta joy: tanlangan mavzu va daraja (o'z darajasi va undan osonlari) */
export function makeRound(topic: GlobeTopic, level: Level, rnd: Rng = Math.random): Place[] {
  const pool = PLACES.filter(p => p.level <= level && (topic === 'mixed' || (topic === 'capitals' ? p.kind === 'capital' : p.kind === 'nature')));
  // Avval shu darajadagilar (qiyinroq), keyin osonroqlari — daraja sezilsin
  const hard = shuffle(pool.filter(p => p.level === level), rnd);
  const easy = shuffle(pool.filter(p => p.level < level), rnd);
  const picked = [...hard.slice(0, Math.ceil(ROUNDS * 0.6)), ...easy];
  for (const p of hard.slice(Math.ceil(ROUNDS * 0.6))) picked.push(p);
  return shuffle(picked.slice(0, ROUNDS), rnd);
}

export const starsFor = (total: number) => (total >= 8000 ? 3 : total >= 6000 ? 2 : total >= 3500 ? 1 : 0);
