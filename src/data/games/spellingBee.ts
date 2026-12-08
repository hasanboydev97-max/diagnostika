/**
 * Spelling Bee o'yini uchun o'rnatilgan (zaxira) kontent.
 * O'yin avval kontentni serverdan (GameContent) oladi; server ishlamasa shu ro'yxat ishlatiladi.
 * Shu fayl `npm run seed:games` orqali bazaga ham yoziladi.
 */

export const SPELLING_WORDS_LIST = [
  // Level 1: Basic 4-6 letter words
  ['APPLE', 'WATER', 'EARTH', 'SOLAR', 'RIVER', 'CLOUD', 'BREAD', 'MUSIC', 'HOUSE', 'LIGHT', 'OCEAN', 'PLANT', 'TRAIN', 'SMILE'],
  // Level 2: 6-7 letter science & nature words
  ['PLANET', 'ROCKET', 'GALAXY', 'ENERGY', 'FUTURE', 'FOREST', 'ANIMAL', 'SPRING', 'SILVER', 'YELLOW', 'MONKEY', 'DOCTOR', 'FARMER'],
  // Level 3: 7-8 letter general & academic words
  ['FREEDOM', 'SYSTEM', 'SCIENCE', 'NATURE', 'VICTORY', 'CRYSTAL', 'DIAMOND', 'WEATHER', 'MORNING', 'STUDENT', 'TEACHER', 'HISTORY'],
  // Level 4: 8-9 letter advanced words
  ['CHAMPION', 'UNIVERSE', 'TREASURE', 'SPLENDID', 'KNOWLEDGE', 'MOUNTAIN', 'KEYBOARD', 'HOSPITAL', 'DISCOVERY', 'LANGUAGE', 'CREATIVE'],
  // Level 5: Master vocabulary words
  ['INTELLIGENCE', 'ASTRONOMY', 'BEAUTIFUL', 'COMMUNITY', 'DEVELOPER', 'EDUCATION', 'FANTASTIC', 'GEOGRAPHY', 'IMPORTANT', 'WONDERFUL']
];
