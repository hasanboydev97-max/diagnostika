import express from 'express';
import { generateText, generateVision, explainMistake, generateDiagnosticSummary } from '../controllers/aiController.js';
import { authMiddleware } from '../middleware/auth.js';
import { validate, serverSchemas } from '../middleware/validate.js';
import { publicAiLimiter } from '../config/security.js';

const router = express.Router();

// ─── Faqat o'qituvchilar (erkin prompt) ──────────────────────────────────────
// Avval login'siz ochiq edi — istalgan odam AI kvotasini bepul "proxy" sifatida ishlata olardi.
router.post('/generate-text', authMiddleware, generateText);
router.post('/generate-vision', authMiddleware, generateVision);

// ─── O'quvchilar uchun ochiq (tuzilgan ma'lumot, prompt serverda quriladi) ───
router.post('/diagnostic-summary', publicAiLimiter, validate(serverSchemas.diagnosticSummary), generateDiagnosticSummary);
router.post('/explain-mistake', publicAiLimiter, validate(serverSchemas.explainMistake), explainMistake);

export default router;
