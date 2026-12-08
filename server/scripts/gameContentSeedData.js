/**
 * Seed uchun ma'lumot: o'yinlardagi o'rnatilgan kontentni GameContent elementlariga aylantiradi.
 * Manba — frontend ishlatadigan ayni fayllar (src/data/games/*.ts), shuning uchun hech narsa yo'qolmaydi
 * va ikki joyda nusxa saqlanmaydi.
 */
import { validateContentItem } from '../config/gameContent.js';

const DIFFICULTY = { easy: 1, medium: 2, hard: 3 };
const TRIVIA_SUBJECT = {
  science: 'Tabiiy fanlar', computers: 'Informatika', geography: 'Geografiya', history: 'Tarix', general: 'Umumiy bilim',
};
const CATEGORY_SUBJECT = { Matematika: 'Matematika', Fizika: 'Fizika', Kimyo: 'Kimyo', Mantiq: 'Mantiq', 'Ona Tili': 'Ona tili' };
const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 80);

export async function buildSeedItems() {
  const base = new URL('../../src/', import.meta.url);
  const load = p => import(new URL(p, base).href);
  const [{ WORD_BANK: EN }, { WORD_BANK: RU }, { SPELLING_WORDS_LIST }, { BLAST_ROUNDS }, { MATCH_DATABASE },
    { FORMULA_DATABASE }, { INSPECTOR_DATABASE }, { COUNTRIES }, { UZBEK_QUESTION_BANK }] = await Promise.all([
    load('data/games/englishWords.ts'), load('data/games/russianWords.ts'), load('data/games/spellingBee.ts'),
    load('data/games/wordBlast.ts'), load('data/games/matchMaster.ts'), load('data/games/formulaChain.ts'),
    load('data/games/mistakeInspector.ts'), load('data/games/countries.ts'), load('services/openTriviaService.ts'),
  ]);

  const raw = [];
  const add = (gameId, seedKey, input) => raw.push({ gameId, seedKey: `${gameId}:${seedKey}`, input });

  EN.forEach(w => add('english-words', slug(`${w.uzbek}-${w.english}`), { payload: w, difficulty: 1 }));
  RU.forEach(w => add('russian-words', slug(`${w.uzbek}-${w.russian}`), { payload: w, difficulty: 1 }));
  SPELLING_WORDS_LIST.forEach((words, i) => words.forEach(word =>
    add('spelling-bee', slug(word), { payload: { word, level: i + 1 }, difficulty: i < 2 ? 1 : i < 3 ? 2 : 3 })));
  Object.entries(UZBEK_QUESTION_BANK).forEach(([categoryKey, list]) => list.forEach(q => add('global-trivia', slug(q.id), {
    payload: { question: q.question, correctAnswer: q.correctAnswer, options: q.options, category: q.category, categoryKey },
    subject: TRIVIA_SUBJECT[categoryKey] || 'Umumiy bilim',
    difficulty: DIFFICULTY[q.difficulty] || 2,
  })));
  COUNTRIES.forEach(c => add('flag-quiz', c.code, {
    payload: { name: c.name, capital: c.capital, code: c.code, region: c.region }, topic: c.region, difficulty: c.difficulty,
  }));
  MATCH_DATABASE.forEach(p => add('match-master', slug(p.pairId), {
    payload: { itemA: p.itemA, itemB: p.itemB, category: p.category }, subject: CATEGORY_SUBJECT[p.category] || p.category, topic: p.category,
  }));
  FORMULA_DATABASE.forEach(f => add('formula-chain', slug(f.id), {
    payload: { title: f.title, category: f.category, blocks: f.blocks, hint: f.hint }, subject: CATEGORY_SUBJECT[f.category] || f.category,
  }));
  BLAST_ROUNDS.forEach(r => add('word-blast', slug(r.title), { payload: r, topic: r.title }));
  INSPECTOR_DATABASE.forEach(t => add('mistake-inspector', slug(t.id), {
    payload: { title: t.title, category: t.category, steps: t.steps, fixOptions: t.fixOptions, correctFixIndex: t.correctFixIndex },
    subject: CATEGORY_SUBJECT[t.category] || t.category,
  }));

  const items = [];
  const errors = [];
  const seen = new Set();
  for (const { gameId, seedKey, input } of raw) {
    if (seen.has(seedKey)) { errors.push(`${seedKey}: takroriy kalit`); continue; }
    seen.add(seedKey);
    const r = validateContentItem(gameId, input);
    if (!r.ok) { errors.push(`${seedKey}: ${r.message}`); continue; }
    items.push({ ...r.value, seedKey, visibility: 'global', source: 'seed', createdBy: null, isActive: true });
  }
  return { items, errors };
}
