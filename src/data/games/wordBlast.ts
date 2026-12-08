/**
 * Tezkor Atamalar (Word Blast) o'yini uchun o'rnatilgan (zaxira) kontent.
 * O'yin avval kontentni serverdan (GameContent) oladi; server ishlamasa shu ro'yxat ishlatiladi.
 * Shu fayl `npm run seed:games` orqali bazaga ham yoziladi.
 */

export interface GameRound {
  title: string;
  categories: string[];
  words: { term: string; categoryIndex: number }[];
}

export const BLAST_ROUNDS: GameRound[] = [
  {
    title: 'Davlatlar va Ularning Poytaxtlari',
    categories: ['O\'zbekiston', 'Fransiya', 'Yaponiya'],
    words: [
      { term: 'Toshkent', categoryIndex: 0 },
      { term: 'Parij', categoryIndex: 1 },
      { term: 'Tokio', categoryIndex: 2 },
      { term: 'Samarqand', categoryIndex: 0 },
      { term: 'Lion', categoryIndex: 1 },
      { term: 'Kioto', categoryIndex: 2 },
      { term: 'Buxoro', categoryIndex: 0 },
      { term: 'Marsel', categoryIndex: 1 }
    ]
  },
  {
    title: 'Fanlar Atamalari',
    categories: ['Fizika', 'Kimyo', 'Biologiya'],
    words: [
      { term: 'Tezlanish', categoryIndex: 0 },
      { term: 'Valentlik', categoryIndex: 1 },
      { term: 'DNK', categoryIndex: 2 },
      { term: 'Kuchlanish', categoryIndex: 0 },
      { term: 'Reaksiya', categoryIndex: 1 },
      { term: 'Hujayra', categoryIndex: 2 },
      { term: 'Massasizlik', categoryIndex: 0 },
      { term: 'Molekula', categoryIndex: 1 }
    ]
  },
  {
    title: 'Tillar Lug\'ati (Tarjima categoriyasi)',
    categories: ['Kitob / O\'qish', 'Tabiat / Havo', 'Texnologiya'],
    words: [
      { term: 'Book', categoryIndex: 0 },
      { term: 'Rain', categoryIndex: 1 },
      { term: 'Computer', categoryIndex: 2 },
      { term: 'Library', categoryIndex: 0 },
      { term: 'Sun', categoryIndex: 1 },
      { term: 'Software', categoryIndex: 2 }
    ]
  }
];
