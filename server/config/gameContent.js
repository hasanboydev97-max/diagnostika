/**
 * O'yinlar kontenti katalogi: qaysi o'yin qanday kontent turini va payload shaklini qabul qiladi.
 * Frontenddagi muharrir maydonlari: src/pages/Games/content/gameContentConfig.ts — ikkalasini birga yangilang.
 */
import { z } from 'zod';

const text = (max = 300) => z.string().trim().min(1, "Bo'sh bo'lmasin").max(max);
const optionList = (n, max = 200) =>
  z.array(text(max)).length(n, `Aynan ${n} ta variant kerak`)
    .refine(a => new Set(a.map(s => s.toLowerCase())).size === a.length, "Variantlar takrorlanmasin");

/** Variantlar orasida to'g'ri javob bo'lmasligi kerak (u alohida maydonda) */
const notAmong = (answerKey, optionsKey) => p =>
  !p[optionsKey].some(o => o.toLowerCase() === String(p[answerKey]).toLowerCase());

export const GAME_CONTENT = {
  'english-words': {
    type: 'word',
    title: 'English Words',
    defaultSubject: 'Ingliz tili',
    language: 'en',
    payload: z.object({ uzbek: text(100), english: text(100), options: optionList(3, 100) })
      .refine(notAmong('english', 'options'), { message: "Noto'g'ri variantlar to'g'ri tarjimani takrorlamasin", path: ['options'] }),
  },
  'russian-words': {
    type: 'word',
    title: "Rus so'zlari",
    defaultSubject: 'Rus tili',
    language: 'ru',
    payload: z.object({ uzbek: text(100), russian: text(100), options: optionList(3, 100) })
      .refine(notAmong('russian', 'options'), { message: "Noto'g'ri variantlar to'g'ri tarjimani takrorlamasin", path: ['options'] }),
  },
  'spelling-bee': {
    type: 'word',
    title: 'Spelling Bee',
    defaultSubject: 'Ingliz tili',
    language: 'en',
    // level — o'yin bosqichi (1–5): har bosqich o'z so'zlar ro'yxatidan foydalanadi
    payload: z.object({
      word: z.string().trim().regex(/^[A-Za-z]{3,15}$/, "3–15 ta lotin harfidan iborat inglizcha so'z"),
      level: z.number().int().min(1).max(5).default(1),
    }).transform(p => ({ word: p.word.toUpperCase(), level: p.level })),
  },
  'global-trivia': {
    type: 'question',
    title: 'Bilimlar bellashuvi',
    defaultSubject: 'Umumiy bilim',
    language: 'uz',
    payload: z.object({
      question: text(500),
      correctAnswer: text(200),
      options: z.array(text(200)).length(4, 'Aynan 4 ta variant kerak'),
      category: z.string().trim().max(100).default('Umumiy bilim'),
      categoryKey: z.enum(['science', 'computers', 'geography', 'history', 'general']).default('general'),
    }).refine(p => p.options.some(o => o.toLowerCase() === p.correctAnswer.toLowerCase()), {
      message: "To'g'ri javob variantlar orasida bo'lishi kerak", path: ['correctAnswer'],
    }).refine(p => new Set(p.options.map(o => o.toLowerCase())).size === 4, {
      message: 'Variantlar takrorlanmasin', path: ['options'],
    }),
  },
  'flag-quiz': {
    type: 'country',
    title: 'Bayroqlar va Poytaxtlar',
    defaultSubject: 'Geografiya',
    language: 'uz',
    payload: z.object({
      name: text(100),
      capital: text(100),
      code: z.string().trim().toLowerCase().regex(/^[a-z]{2}$/, 'ISO kod 2 ta harf (masalan: uz)'),
      region: text(100),
    }),
  },
  'match-master': {
    type: 'pair',
    title: 'Juftliklar',
    defaultSubject: 'Umumiy bilim',
    language: 'uz',
    payload: z.object({ itemA: text(60), itemB: text(60), category: z.string().trim().max(60).default('Umumiy') })
      .refine(p => p.itemA.toLowerCase() !== p.itemB.toLowerCase(), { message: 'Juftlikning ikki tomoni bir xil bo\'lmasin', path: ['itemB'] }),
  },
  'formula-chain': {
    type: 'formula',
    title: 'Formula Zanjiri',
    defaultSubject: 'Fizika',
    language: 'uz',
    payload: z.object({
      title: text(150),
      category: z.enum(['Matematika', 'Fizika', 'Kimyo', 'Mantiq']),
      blocks: z.array(text(20)).min(3, 'Kamida 3 ta blok').max(12, "Ko'pi bilan 12 ta blok"),
      hint: z.string().trim().max(200).default(''),
    }),
  },
  'word-blast': {
    type: 'term',
    title: 'Tezkor Atamalar',
    defaultSubject: 'Umumiy bilim',
    language: 'uz',
    payload: z.object({
      title: text(150),
      categories: z.array(text(60)).min(2).max(4),
      words: z.array(z.object({ term: text(60), categoryIndex: z.number().int().min(0).max(3) })).min(3).max(20),
    }).refine(p => p.words.every(w => w.categoryIndex < p.categories.length), {
      message: "Har bir atama mavjud kategoriyaga tegishli bo'lsin", path: ['words'],
    }),
  },
  'mistake-inspector': {
    type: 'question',
    title: 'Xato Detektivi',
    defaultSubject: 'Matematika',
    language: 'uz',
    payload: z.object({
      title: text(200),
      category: z.enum(['Matematika', 'Ona Tili', 'Fizika', 'Mantiq']),
      steps: z.array(z.object({
        stepIndex: z.number().int().min(0).max(9),
        text: text(300),
        isWrong: z.boolean(),
        explanation: z.string().trim().max(300).optional(),
      })).min(2).max(6),
      fixOptions: z.array(text(200)).length(3, 'Aynan 3 ta tuzatish varianti kerak'),
      correctFixIndex: z.number().int().min(0).max(2),
    }).refine(p => p.steps.filter(s => s.isWrong).length === 1, {
      message: "Aynan bitta qadam xato deb belgilanishi kerak", path: ['steps'],
    }),
  },
};

export const CONTENT_GAME_IDS = Object.keys(GAME_CONTENT);

/** Kontent elementining umumiy (o'yindan qat'i nazar) maydonlari */
export const contentMetaSchema = z.object({
  subject: z.string().trim().max(100).optional(),
  grade: z.union([z.number().int().min(1).max(11), z.null()]).optional(),
  topic: z.string().trim().max(150).optional(),
  difficulty: z.number().int().min(1).max(3).optional(),
  language: z.string().trim().max(10).optional(),
  isActive: z.boolean().optional(),
});

/**
 * Bitta kontent elementini tekshiradi va saqlashga tayyor holatga keltiradi.
 * @returns {{ ok: true, value: object } | { ok: false, message: string }}
 */
export function validateContentItem(gameId, input) {
  const game = GAME_CONTENT[gameId];
  if (!game) return { ok: false, message: "Noma'lum o'yin" };
  const meta = contentMetaSchema.safeParse(input || {});
  if (!meta.success) return { ok: false, message: meta.error.issues[0]?.message || "Ma'lumot noto'g'ri" };
  const payload = game.payload.safeParse(input?.payload);
  if (!payload.success) {
    const issue = payload.error.issues[0];
    const where = issue?.path?.length ? `${issue.path.join('.')}: ` : '';
    return { ok: false, message: `${where}${issue?.message || "Ma'lumot noto'g'ri"}` };
  }
  return {
    ok: true,
    value: {
      gameId,
      type: game.type,
      payload: payload.data,
      subject: meta.data.subject ?? game.defaultSubject,
      grade: meta.data.grade ?? null,
      topic: meta.data.topic ?? '',
      difficulty: meta.data.difficulty ?? 2,
      language: meta.data.language ?? game.language,
      ...(meta.data.isActive !== undefined ? { isActive: meta.data.isActive } : {}),
    },
  };
}
