/**
 * Kontent muharriri uchun o'yinlar konfiguratsiyasi: forma maydonlari, Excel/CSV ustunlari va ro'yxatdagi qisqa ko'rinish.
 * Server tomondagi tekshiruv: server/config/gameContent.js — ikkalasini birga yangilang.
 */

export type FieldKind = 'text' | 'textarea' | 'list' | 'number' | 'select' | 'json';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** list: nechta element kerak (ko'rsatma uchun); select: variantlar */
  count?: number;
  options?: { value: string; label: string }[];
  placeholder?: string;
  min?: number;
  max?: number;
  /** list: elementlar qanday ajratiladi (standart — yangi qator) */
  separator?: 'newline' | 'space';
}

export interface GameContentDef {
  id: string;
  title: string;
  emoji: string;
  defaultSubject: string;
  fields: FieldDef[];
  /** Excel/CSV ustunlari tartibi (payload kalitlari; "options.0" kabi indeksli). null — import qo'llanmaydi */
  importColumns: { key: string; header: string }[] | null;
  aiSupported: boolean;
  summary: (p: any) => string;
  empty: () => Record<string, unknown>;
}

const TRIVIA_CATEGORIES = [
  { value: 'science', label: 'Fan va tabiat' },
  { value: 'computers', label: 'IT va kompyuter' },
  { value: 'geography', label: 'Geografiya' },
  { value: 'history', label: 'Tarix' },
  { value: 'general', label: 'Umumiy bilim' },
];
const SUBJECT_CATS = (list: string[]) => list.map(v => ({ value: v, label: v }));

export const GAME_CONTENT_DEFS: GameContentDef[] = [
  {
    id: 'english-words', title: 'English Words', emoji: '🔤', defaultSubject: 'Ingliz tili', aiSupported: true,
    fields: [
      { key: 'uzbek', label: "O'zbekcha so'z", kind: 'text', placeholder: 'Olma' },
      { key: 'english', label: "Inglizcha to'g'ri tarjima", kind: 'text', placeholder: 'Apple' },
      { key: 'options', label: "3 ta noto'g'ri variant (har qatorda bittadan)", kind: 'list', count: 3, placeholder: 'Pear\nPlum\nMelon' },
    ],
    importColumns: [
      { key: 'uzbek', header: "O'zbekcha" }, { key: 'english', header: 'Inglizcha' },
      { key: 'options.0', header: "Noto'g'ri 1" }, { key: 'options.1', header: "Noto'g'ri 2" }, { key: 'options.2', header: "Noto'g'ri 3" },
    ],
    summary: p => `${p.uzbek} → ${p.english}`,
    empty: () => ({ uzbek: '', english: '', options: ['', '', ''] }),
  },
  {
    id: 'russian-words', title: "Rus so'zlari", emoji: '🇷🇺', defaultSubject: 'Rus tili', aiSupported: true,
    fields: [
      { key: 'uzbek', label: "O'zbekcha so'z", kind: 'text', placeholder: 'Olma' },
      { key: 'russian', label: "Ruscha to'g'ri tarjima", kind: 'text', placeholder: 'Яблоко' },
      { key: 'options', label: "3 ta noto'g'ri variant (har qatorda bittadan)", kind: 'list', count: 3 },
    ],
    importColumns: [
      { key: 'uzbek', header: "O'zbekcha" }, { key: 'russian', header: 'Ruscha' },
      { key: 'options.0', header: "Noto'g'ri 1" }, { key: 'options.1', header: "Noto'g'ri 2" }, { key: 'options.2', header: "Noto'g'ri 3" },
    ],
    summary: p => `${p.uzbek} → ${p.russian}`,
    empty: () => ({ uzbek: '', russian: '', options: ['', '', ''] }),
  },
  {
    id: 'spelling-bee', title: 'Spelling Bee', emoji: '🎧', defaultSubject: 'Ingliz tili', aiSupported: true,
    fields: [
      { key: 'word', label: "Inglizcha so'z (3–15 harf)", kind: 'text', placeholder: 'PLANET' },
      { key: 'level', label: 'Bosqich (1–5)', kind: 'number', min: 1, max: 5 },
    ],
    importColumns: [{ key: 'word', header: "So'z" }, { key: 'level', header: 'Bosqich (1-5)' }],
    summary: p => `${p.word} · ${p.level}-bosqich`,
    empty: () => ({ word: '', level: 1 }),
  },
  {
    id: 'global-trivia', title: 'Bilimlar bellashuvi', emoji: '🌍', defaultSubject: 'Umumiy bilim', aiSupported: true,
    fields: [
      { key: 'question', label: 'Savol', kind: 'textarea' },
      { key: 'correctAnswer', label: "To'g'ri javob", kind: 'text' },
      { key: 'options', label: "4 ta variant, to'g'ri javob ham ichida (har qatorda bittadan)", kind: 'list', count: 4 },
      { key: 'category', label: "Kategoriya nomi (o'yinda ko'rinadi)", kind: 'text', placeholder: 'Fan va Tabiat' },
      { key: 'categoryKey', label: "O'yin bo'limi", kind: 'select', options: TRIVIA_CATEGORIES },
    ],
    importColumns: [
      { key: 'question', header: 'Savol' }, { key: 'correctAnswer', header: "To'g'ri javob" },
      { key: 'options.0', header: 'Variant 1' }, { key: 'options.1', header: 'Variant 2' },
      { key: 'options.2', header: 'Variant 3' }, { key: 'options.3', header: 'Variant 4' },
      { key: 'categoryKey', header: "Bo'lim (science/computers/geography/history/general)" },
    ],
    summary: p => p.question,
    empty: () => ({ question: '', correctAnswer: '', options: ['', '', '', ''], category: 'Umumiy bilim', categoryKey: 'general' }),
  },
  {
    id: 'flag-quiz', title: 'Bayroqlar va Poytaxtlar', emoji: '🗺️', defaultSubject: 'Geografiya', aiSupported: false,
    fields: [
      { key: 'name', label: 'Davlat nomi', kind: 'text' },
      { key: 'capital', label: 'Poytaxti', kind: 'text' },
      { key: 'code', label: 'ISO kod (2 harf, masalan: uz)', kind: 'text' },
      { key: 'region', label: 'Mintaqa', kind: 'text', placeholder: 'Osiyo' },
    ],
    importColumns: [
      { key: 'name', header: 'Davlat' }, { key: 'capital', header: 'Poytaxt' }, { key: 'code', header: 'ISO kod' }, { key: 'region', header: 'Mintaqa' },
    ],
    summary: p => `${p.name} — ${p.capital}`,
    empty: () => ({ name: '', capital: '', code: '', region: '' }),
  },
  {
    id: 'match-master', title: 'Juftliklar', emoji: '🧩', defaultSubject: 'Umumiy bilim', aiSupported: true,
    fields: [
      { key: 'itemA', label: '1-karta', kind: 'text', placeholder: 'Suv' },
      { key: 'itemB', label: '2-karta (juftligi)', kind: 'text', placeholder: 'H₂O' },
      { key: 'category', label: 'Kategoriya', kind: 'text', placeholder: 'Kimyo' },
    ],
    importColumns: [{ key: 'itemA', header: '1-karta' }, { key: 'itemB', header: '2-karta' }, { key: 'category', header: 'Kategoriya' }],
    summary: p => `${p.itemA} ↔ ${p.itemB}`,
    empty: () => ({ itemA: '', itemB: '', category: '' }),
  },
  {
    id: 'formula-chain', title: 'Formula Zanjiri', emoji: '🧪', defaultSubject: 'Fizika', aiSupported: false,
    fields: [
      { key: 'title', label: 'Formula nomi', kind: 'text', placeholder: 'Nyutonning II qonuni' },
      { key: 'category', label: 'Fan', kind: 'select', options: SUBJECT_CATS(['Matematika', 'Fizika', 'Kimyo', 'Mantiq']) },
      { key: 'blocks', label: "Bloklar to'g'ri tartibda (bo'sh joy bilan ajrating)", kind: 'list', separator: 'space', placeholder: 'F = m · a' },
      { key: 'hint', label: 'Yordamchi izoh', kind: 'text', placeholder: 'Kuch = Massa × Tezlanish' },
    ],
    importColumns: [
      { key: 'title', header: 'Nomi' }, { key: 'category', header: 'Fan (Matematika/Fizika/Kimyo/Mantiq)' },
      { key: 'blocks', header: "Bloklar (bo'sh joy bilan)" }, { key: 'hint', header: 'Izoh' },
    ],
    summary: p => `${p.title}: ${(p.blocks || []).join(' ')}`,
    empty: () => ({ title: '', category: 'Fizika', blocks: [], hint: '' }),
  },
  {
    id: 'word-blast', title: 'Tezkor Atamalar', emoji: '💥', defaultSubject: 'Umumiy bilim', aiSupported: false,
    fields: [
      { key: 'title', label: 'Raund nomi', kind: 'text' },
      { key: 'categories', label: '2–4 ta guruh (har qatorda bittadan)', kind: 'list' },
      { key: 'words', label: 'Atamalar (JSON): [{"term":"Toshkent","categoryIndex":0}, ...]', kind: 'json' },
    ],
    importColumns: null,
    summary: p => `${p.title} (${(p.words || []).length} ta atama)`,
    empty: () => ({ title: '', categories: [], words: [] }),
  },
  {
    id: 'mistake-inspector', title: 'Xato Detektivi', emoji: '🔍', defaultSubject: 'Matematika', aiSupported: false,
    fields: [
      { key: 'title', label: 'Topshiriq nomi', kind: 'text' },
      { key: 'category', label: 'Fan', kind: 'select', options: SUBJECT_CATS(['Matematika', 'Ona Tili', 'Fizika', 'Mantiq']) },
      { key: 'steps', label: 'Qadamlar (JSON): [{"stepIndex":0,"text":"...","isWrong":false}, ...] — aynan bittasi isWrong: true', kind: 'json' },
      { key: 'fixOptions', label: '3 ta tuzatish varianti (har qatorda bittadan)', kind: 'list', count: 3 },
      { key: 'correctFixIndex', label: "To'g'ri tuzatish raqami (0, 1 yoki 2)", kind: 'number', min: 0, max: 2 },
    ],
    importColumns: null,
    summary: p => p.title,
    empty: () => ({ title: '', category: 'Matematika', steps: [], fixOptions: ['', '', ''], correctFixIndex: 0 }),
  },
];

export const findGameDef = (id: string) => GAME_CONTENT_DEFS.find(g => g.id === id) || GAME_CONTENT_DEFS[0];

/** Umumiy (meta) ustunlar — har bir importda payload ustunlaridan keyin keladi */
export const META_IMPORT_COLUMNS = [
  { key: 'subject', header: 'Fan' },
  { key: 'grade', header: 'Sinf (1-11)' },
  { key: 'topic', header: 'Mavzu' },
  { key: 'difficulty', header: 'Qiyinlik (1-3)' },
];

/** Excel/CSV qatorini server kutayotgan elementga aylantiradi */
export function rowToItem(def: GameContentDef, row: unknown[]): Record<string, unknown> {
  const cols = def.importColumns || [];
  const payload: Record<string, any> = {};
  cols.forEach((c, i) => {
    const raw = String(row[i] ?? '').trim();
    const [key, idx] = c.key.split('.');
    if (idx !== undefined) {
      payload[key] = payload[key] || [];
      payload[key][Number(idx)] = raw;
    } else if (key === 'blocks') {
      payload[key] = raw.split(/\s+/).filter(Boolean);
    } else if (key === 'level') {
      payload[key] = raw ? Number(raw) : 1;
    } else if (raw !== '' || key !== 'categoryKey') {
      payload[key] = raw;
    }
  });
  const meta = row.slice(cols.length);
  const num = (v: unknown) => (String(v ?? '').trim() === '' ? undefined : Number(v));
  const item: Record<string, unknown> = { payload };
  if (String(meta[0] ?? '').trim()) item.subject = String(meta[0]).trim();
  if (num(meta[1]) !== undefined) item.grade = num(meta[1]);
  if (String(meta[2] ?? '').trim()) item.topic = String(meta[2]).trim();
  if (num(meta[3]) !== undefined) item.difficulty = num(meta[3]);
  return item;
}
