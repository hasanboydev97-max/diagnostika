import express from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { submitScore, getLeaderboard, getOverallLeaderboard } from '../controllers/gamesController.js';
import {
  getGameContent,
  listContent,
  createContent,
  bulkCreateContent,
  updateContent,
  deleteContent,
  aiSuggestContent,
} from '../controllers/gameContentController.js';
import {
  createClass,
  listClasses,
  updateClass,
  joinClass,
  classDirectory,
  getStudentSession,
  submitAnswers,
  studentClassLeaderboard,
  classReport,
  schoolLeaderboard,
} from '../controllers/gameClassController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Reytingga natija yuborish. Maktabda butun sinf bitta tashqi IP dan chiqadi, shuning uchun:
//  - bitta o'yinchi (IP + ism) 10 daqiqada ko'pi bilan 30 ta (bitta o'yin 60–90 soniya — halol o'yinchi bundan ko'p yubormaydi);
//  - bitta IP dan jami 600 ta (40 kishilik sinf uchun yetarli, lekin cheksiz spam emas).
const playerKey = req => `${ipKeyGenerator(req.ip)}:${String(req.body?.playerName || '').trim().toUpperCase().slice(0, 30)}`;
export const scoreLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: playerKey,
  message: { message: "Juda ko'p natija yuborildi. Birozdan so'ng qayta urinib ko'ring." },
});
export const scoreIpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Juda ko'p natija yuborildi. Birozdan so'ng qayta urinib ko'ring." },
});

// AI takliflari qimmat: bitta IP dan 10 daqiqada 10 ta
const aiSuggestLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "AI so'rovlari limiti. Birozdan so'ng qayta urinib ko'ring." },
});

router.post('/score', scoreIpLimiter, scoreLimiter, submitScore);
router.get('/leaderboard', getOverallLeaderboard);
router.get('/leaderboard/:gameId', getLeaderboard);

// O'yin kontenti (ochiq — o'quvchilar login'siz o'ynaydi)
router.get('/content/:gameId', getGameContent);

// Kontent muharriri (o'qituvchi/admin)
router.get('/content-manage', authMiddleware, listContent);
router.post('/content-manage', authMiddleware, createContent);
router.post('/content-manage/bulk', authMiddleware, bulkCreateContent);
router.post('/content-manage/ai-suggest', authMiddleware, aiSuggestLimiter, aiSuggestContent);
router.put('/content-manage/:id', authMiddleware, updateContent);
router.delete('/content-manage/:id', authMiddleware, deleteContent);

// ─── Sinf rejimi ───────────────────────────────────────────────────────────
// Sinfga kirish: kodni taxmin qilishga qarshi (32^6 ≈ 1 mlrd variant) — bitta IP dan 10 daqiqada 150 urinish
// (butun sinf bitta maktab IP sidan bir vaqtda kiradi, shuning uchun chegara past emas)
const joinLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Juda ko'p urinish. Birozdan so'ng qayta urinib ko'ring." },
});
// Javoblar: o'quvchi tokeni bo'yicha (bir maktab IP sidagi butun sinf bir-birini cheklamasin)
const answersLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => (req.headers['x-game-token'] ? `game-token:${String(req.headers['x-game-token']).slice(-48)}` : ipKeyGenerator(req.ip)),
  message: { message: "Juda ko'p so'rov" },
});

router.post('/classes/join', joinLimiter, joinClass);
router.get('/classes/directory', joinLimiter, classDirectory);
router.get('/class-session', getStudentSession);
router.post('/answers', answersLimiter, submitAnswers);
router.get('/class-leaderboard', studentClassLeaderboard);

router.get('/classes', authMiddleware, listClasses);
router.post('/classes', authMiddleware, createClass);
router.patch('/classes/:id', authMiddleware, updateClass);
router.get('/classes/:id/report', authMiddleware, classReport);
router.get('/school-leaderboard', authMiddleware, schoolLeaderboard);

export default router;
