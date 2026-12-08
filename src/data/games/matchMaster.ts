/**
 * Juftliklar (Match Master) o'yini uchun o'rnatilgan (zaxira) kontent.
 * O'yin avval kontentni serverdan (GameContent) oladi; server ishlamasa shu ro'yxat ishlatiladi.
 * Shu fayl `npm run seed:games` orqali bazaga ham yoziladi.
 */

export interface MatchPair {
  pairId: string;
  itemA: string;
  itemB: string;
  category: string;
}

export const MATCH_DATABASE: MatchPair[] = [
  // Kimyo
  { pairId: 'p1', itemA: 'Suv', itemB: 'H₂O', category: 'Kimyo' },
  { pairId: 'p2', itemA: 'Temir', itemB: 'Fe', category: 'Kimyo' },
  { pairId: 'p3', itemA: 'Oltin', itemB: 'Au', category: 'Kimyo' },
  { pairId: 'p4', itemA: 'Kislorod', itemB: 'O₂', category: 'Kimyo' },
  { pairId: 'p5', itemA: 'Tuz', itemB: 'NaCl', category: 'Kimyo' },
  { pairId: 'p6', itemA: 'Kumush', itemB: 'Ag', category: 'Kimyo' },
  // Chet tillari
  { pairId: 'p7', itemA: 'Apple', itemB: 'Olma', category: 'Ingliz tili' },
  { pairId: 'p8', itemA: 'Knowledge', itemB: 'Bilim', category: 'Ingliz tili' },
  { pairId: 'p9', itemA: 'Teacher', itemB: 'O\'qituvchi', category: 'Ingliz tili' },
  { pairId: 'p10', itemA: 'Freedom', itemB: 'Erkinlik', category: 'Ingliz tili' },
  // Geografiya
  { pairId: 'p11', itemA: 'O\'zbekiston', itemB: 'Toshkent', category: 'Geografiya' },
  { pairId: 'p12', itemA: 'Fransiya', itemB: 'Parij', category: 'Geografiya' },
  { pairId: 'p13', itemA: 'Yaponiya', itemB: 'Tokio', category: 'Geografiya' },
  { pairId: 'p14', itemA: 'Buyuk Britaniya', itemB: 'London', category: 'Geografiya' },
];
