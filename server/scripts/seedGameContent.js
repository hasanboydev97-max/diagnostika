/**
 * O'yinlar kontentini (src/data/games/*.ts va trivia banki) MongoDB'dagi GameContent ga ko'chiradi.
 *
 *   npm run seed:games            — bazaga yozadi (MONGODB_URI .env dan)
 *   npm run seed:games -- --dry-run — faqat tekshiradi, bazaga tegmaydi
 *
 * Qayta ishga tushirish xavfsiz: har element barqaror `seedKey` bilan upsert qilinadi
 * ($setOnInsert) — mavjud yozuvlar (va admin ularga kiritgan tahrirlar) o'zgarmaydi, hech narsa o'chirilmaydi.
 * Node 22.6+ talab qilinadi (.ts fayllarni to'g'ridan-to'g'ri import qiladi).
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { buildSeedItems } from './gameContentSeedData.js';
import GameContent from '../models/GameContent.js';

const dryRun = process.argv.includes('--dry-run');

const { items, errors } = await buildSeedItems();
const byGame = items.reduce((acc, it) => ({ ...acc, [it.gameId]: (acc[it.gameId] || 0) + 1 }), {});
console.log('Tayyorlangan elementlar:', byGame, 'jami:', items.length);
if (errors.length) {
  console.error(`\n${errors.length} ta element sxemadan o'tmadi:`);
  errors.forEach(e => console.error(' -', e));
  process.exit(1);
}
if (dryRun) {
  console.log('\n--dry-run: bazaga hech narsa yozilmadi.');
  process.exit(0);
}

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI topilmadi (.env)');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI);
const res = await GameContent.bulkWrite(
  items.map(it => ({
    updateOne: {
      filter: { seedKey: it.seedKey },
      update: { $setOnInsert: it },
      upsert: true,
    },
  })),
  { ordered: false },
);
console.log(`Yangi qo'shildi: ${res.upsertedCount}, avvaldan bor edi: ${items.length - res.upsertedCount}`);
await mongoose.disconnect();
