/**
 * Diagnostika natijalari API (avval server/index.js ichida inline edi).
 *
 * Kirish qoidalari:
 *  - O'qituvchi (JWT)         → istalgan natijani to'liq (PIN bilan) ko'radi va tahrirlaydi.
 *  - O'quvchi / ota-ona       → avval POST /results/:id/access orqali PIN ni serverda tekshiradi,
 *                               javobda natijaga bog'langan token oladi va keyingi so'rovlarda
 *                               `X-Result-Token` sarlavhasida yuboradi. PIN hech qachon qaytarilmaydi.
 */
import express from 'express';
import mongoose from 'mongoose';

import { Result, OnlineTestResult } from '../models/index.js';
import { authMiddleware, getOptionalUser } from '../middleware/auth.js';
import { validate, serverSchemas } from '../middleware/validate.js';
import { pinIpLimiter, pinPerResultLimiter } from '../config/security.js';
import { ENV } from '../config/env.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { broadcastResultToTelegram } from '../services/telegramBot.js';
import {
  signResultToken,
  hasResultAccess,
  getAccessibleResultIds,
  pinMatches,
  toPublicResult,
} from '../utils/resultAccess.js';

const router = express.Router();

const findDiagnosticResult = id => {
  const query = mongoose.Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { id }] } : { id };
  return Result.findOne(query).lean();
};

// ─── Ro'yxat (faqat o'qituvchi) ──────────────────────────────────────────────
router.get('/results', authMiddleware, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const filter = req.userRole === 'admin' ? {} : { teacherId: req.teacherId };
    const results = await Result.find(filter).sort({ _id: -1 }).limit(limit).lean();
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PIN ni serverda tekshirish → kirish tokeni ─────────────────────────────
router.post(
  '/results/:id/access',
  pinIpLimiter,
  pinPerResultLimiter,
  validate(serverSchemas.resultAccess),
  async (req, res) => {
    try {
      const id = String(req.params.id);
      const result = await Result.findOne({ id }).lean();
      // Natija yo'q yoki PIN xato — bir xil javob (ID mavjudligini oshkor qilmaslik uchun)
      if (!result || !pinMatches(result.pin, req.body.pin)) {
        return res.status(401).json({ error: 'ID yoki PIN noto\'g\'ri', code: 'INVALID_PIN' });
      }
      res.json({ accessToken: signResultToken(result.id), result: toPublicResult(result) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },
);

// ─── Bitta natija ────────────────────────────────────────────────────────────
router.get('/results/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const user = getOptionalUser(req);

    const result = await findDiagnosticResult(id);
    if (result) {
      if (user) return res.json(result);
      if (hasResultAccess(req, result.id)) return res.json(toPublicResult(result));
      return res.status(401).json({ error: 'Natijani ko\'rish uchun PIN talab qilinadi', code: 'RESULT_PIN_REQUIRED' });
    }

    // Onlayn test natijalari (PIN tizimisiz) — /online-test-results/:id bilan bir xil ochiqlik
    const query = mongoose.Types.ObjectId.isValid(id) ? { $or: [{ _id: id }, { id }] } : { id };
    const online = await OnlineTestResult.findOne(query).lean();
    if (!online) return res.status(404).json({ error: 'Not found' });
    res.json(toPublicResult(online));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── O'quvchi natijalari tarixi ─────────────────────────────────────────────
// Avval faqat ism bo'yicha ochiq edi — ismni bilgan har kim bolaning barcha natijalarini ko'rardi.
// Endi: o'qituvchi yoki shu o'quvchining kamida bitta natijasiga tokeni bor foydalanuvchi.
router.get('/student-results/:studentName', async (req, res) => {
  try {
    const decodedName = decodeURIComponent(req.params.studentName).trim();
    if (!decodedName) return res.status(400).json({ error: 'Ism talab qilinadi' });
    const regex = new RegExp(`^${escapeRegex(decodedName)}$`, 'i');

    const isTeacher = !!getOptionalUser(req);
    if (!isTeacher) {
      const ids = getAccessibleResultIds(req);
      const owns = ids.length > 0 && await Result.exists({ id: { $in: ids }, studentName: regex });
      if (!owns) {
        return res.status(401).json({ error: 'Natijalarni ko\'rish uchun PIN talab qilinadi', code: 'RESULT_PIN_REQUIRED' });
      }
    }

    // O'quvchi ro'yxatdagi natijani ochganda PIN qayta so'ralmasligi uchun har biriga token beriladi
    // (ro'yxat allaqachon shu ma'lumotlarni ko'rsatadi, ya'ni kirish kengaymaydi).
    const diagResults = (await Result.find({ studentName: regex }).lean())
      .map(r => (isTeacher ? r : { ...r, accessToken: signResultToken(r.id) }));
    const onlineResults = await OnlineTestResult.find({ studentName: regex }).lean();

    const normalizedOnline = onlineResults.map(r => ({
      ...r,
      totalScore: r.totalScore > 0 ? Math.round((r.score / r.totalScore) * 100) : (r.score || 0),
      grade: r.testTitle || 'Onlayn Test',
    }));

    const allResults = [...diagResults, ...normalizedOnline]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .map(toPublicResult);
    res.json(allResults);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Natijani saqlash ────────────────────────────────────────────────────────
const checkInternalSecret = (req, res, next) => {
  const internalSecret = ENV.INTERNAL_API_SECRET;
  const clientSecret = req.headers['x-internal-secret'] || req.body?._secret;
  if (internalSecret && clientSecret !== internalSecret) {
    console.warn(`[/api/results POST] Ruxsatsiz urinish. IP: ${req.ip}`);
    return res.status(403).json({ error: 'Ruxsatsiz amal' });
  }
  next();
};

router.post('/results', checkInternalSecret, validate(serverSchemas.saveResult), async (req, res) => {
  try {
    const safeData = { ...req.body, createdAt: req.body.createdAt || new Date() };

    // Yangi natija: login'siz ham yaratish mumkin (o'quvchi testni topshirganda).
    // Javobda shu natijaga kirish tokeni qaytariladi — o'quvchi PIN kiritmasdan Summary'ni ko'radi.
    const existing = await Result.exists({ id: safeData.id });
    if (!existing) {
      await Result.create(safeData);
      broadcastResultToTelegram(safeData).catch(() => {});
      return res.json({ success: true, accessToken: signResultToken(safeData.id) });
    }

    // Mavjud natija: to'liq qayta yozish — faqat o'qituvchi.
    if (getOptionalUser(req)) {
      await Result.findOneAndUpdate({ id: safeData.id }, safeData, { new: true });
      return res.json({ success: true });
    }

    // Login'siz: faqat shu natijaga tokeni bor foydalanuvchi AI xulosasini yangilay oladi.
    if (!hasResultAccess(req, safeData.id)) {
      return res.status(403).json({ error: 'Ruxsatsiz amal', code: 'RESULT_PIN_REQUIRED' });
    }
    const aiOnly = {};
    for (const key of ['aiSummaryText', 'aiAdviceText', 'aiRoadmap']) {
      if (safeData[key] !== undefined) aiOnly[key] = safeData[key];
    }
    if (Object.keys(aiOnly).length > 0) {
      await Result.updateOne({ id: safeData.id }, { $set: aiOnly });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
