/**
 * Zod Validatsiya Middleware — Express route'lar uchun.
 *
 * Ishlatish:
 *   router.post('/login', validate(loginSchema), loginController);
 *
 * Schema xato bo'lsa — 400 qaytaradi, aniq xato xabari bilan.
 * Schema to'g'ri bo'lsa — `req.body` tozalangan, type-safe ma'lumot bilan to'ldiriladi.
 */
import { z } from 'zod';

/**
 * @param {z.ZodSchema} schema
 * @param {'body' | 'query' | 'params'} target
 */
export function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      // Zod v4: xatolar `issues` da (v3 dagi `errors` maydoni olib tashlangan)
      const errors = result.error.issues.map(e => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return res.status(400).json({
        error: 'Kiritilgan ma\'lumotlar noto\'g\'ri',
        details: errors,
      });
    }

    // Tozalangan va type-safe ma'lumotni req ga yozamiz
    req[target] = result.data;
    next();
  };
}

// Zod schemalar (server tomonida ishlatiladi)
import { z as zod } from 'zod';

export const serverSchemas = {
  login: zod.object({
    email: zod.string().email().toLowerCase().trim(),
    password: zod.string().min(6).max(128),
  }),

  register: zod.object({
    name: zod.string().min(2).max(100).trim(),
    email: zod.string().email().toLowerCase().trim(),
    password: zod.string().min(6).max(128),
    subject: zod.string().min(1).max(100),
  }),

  changePassword: zod.object({
    currentPassword: zod.string().min(1),
    newPassword: zod.string().min(6).max(128),
  }),

  updatePlan: zod.object({
    teacherId: zod.string().min(1),
    plan: zod.enum(['free', 'standard', 'premium']),
    status: zod.enum(['active', 'pending', 'expired']).default('active'),
    durationDays: zod.number().int().min(1).max(3650).default(30),
  }),

  subscriptionRequest: zod.object({
    requestedPlan: zod.enum(['standard', 'premium']),
    paymentNote: zod.string().max(500).optional().default(''),
  }),

  // Onlayn test yaratish — CreateTest sahifasi va AI diagnostika modali yuboradigan shakl.
  // Savollardagi qo'shimcha maydonlar (topic, difficulty, blueprintId, ...) saqlanadi.
  createTest: zod.object({
    id: zod.string().trim().max(100).optional(),
    title: zod.string().trim().min(1, 'Test nomi kiritilmagan').max(200),
    subject: zod.string().trim().max(200).optional(),
    grade: zod.string().trim().max(50).optional(),
    isDiagnostic: zod.boolean().optional(),
    durationMinutes: zod.number().int().min(1).max(600).nullable().optional(),
    startTime: zod.string().max(64).nullable().optional(),
    endTime: zod.string().max(64).nullable().optional(),
    questions: zod.array(
      zod.looseObject({
        questionText: zod.string().max(5000),
        options: zod.array(zod.string().max(2000)).min(2, 'Kamida 2 ta variant kerak').max(8),
        correctOption: zod.union([zod.string().max(2000), zod.number().int().min(0)]).optional(),
      })
    ).min(1, 'Kamida 1 ta savol kerak').max(200, "Bitta testda ko'pi bilan 200 ta savol"),
  }).refine(
    d => !d.startTime || !d.endTime || new Date(d.startTime) < new Date(d.endTime),
    { message: "Tugash vaqti boshlanishidan keyin bo'lishi kerak", path: ['endTime'] }
  ),

  // ─── Diagnostika natijalari ──────────────────────────────────────────────
  saveResult: zod.object({
    id: zod.string().trim().min(1).max(64),
    pin: zod.string().trim().max(16).optional(),
    studentName: zod.string().trim().max(200).optional(),
    grade: zod.string().trim().max(32).optional(),
    blueprintSnapshot: zod.array(zod.any()).max(500).optional(),
    scores: zod.record(zod.string().max(200), zod.number()).optional(),
    totalScore: zod.number().min(0).max(100000).optional(),
    questionResults: zod.record(zod.string().max(32), zod.boolean()).optional(),
    aiSummaryText: zod.string().max(20000).optional(),
    aiAdviceText: zod.string().max(20000).optional(),
    aiRoadmap: zod.array(zod.any()).max(20).nullable().optional(),
    createdAt: zod.union([zod.string().max(64), zod.date()]).optional(),
  }),

  resultAccess: zod.object({
    pin: zod.string().trim().min(1).max(16),
  }),

  // ─── Ochiq AI endpointlari (o'quvchilar login'siz ishlatadi) ──────────────
  // Erkin `prompt` qabul qilinmaydi — server promptni o'zi quradi.
  diagnosticSummary: zod.object({
    studentName: zod.string().trim().min(1).max(120),
    grade: zod.string().trim().max(16).default('5'),
    scores: zod.record(zod.string().max(100), zod.number().min(0).max(100))
      .refine(o => Object.keys(o).length <= 30, 'Juda ko\'p fan'),
    skills: zod.record(zod.string().max(100), zod.number().min(0).max(100))
      .refine(o => Object.keys(o).length <= 30, 'Juda ko\'p ko\'nikma')
      .default({}),
    failedTopics: zod.array(zod.string().max(150)).max(100).default([]),
    failedDifficulties: zod.array(zod.string().max(30)).max(10).default([]),
  }),

  explainMistake: zod.object({
    questionText: zod.string().trim().min(1).max(4000),
    options: zod.array(zod.union([zod.string().max(1000), zod.number()])).max(10).nullable().optional(),
    studentAnswer: zod.union([zod.string().max(1000), zod.number()]).nullable().optional(),
    correctAnswer: zod.union([zod.string().max(1000), zod.number()]).nullable().optional(),
    subject: zod.string().max(100).nullable().optional(),
    grade: zod.union([zod.string().max(16), zod.number()]).nullable().optional(),
  }),
};
