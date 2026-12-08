import express from 'express';
import rateLimit from 'express-rate-limit';
import { submitScore, getLeaderboard } from '../controllers/gamesController.js';
import {
  getGameContent,
  listContent,
  createContent,
  bulkCreateContent,
  updateContent,
  deleteContent,
  aiSuggestContent,
} from '../controllers/gameContentController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// Reytingga natija yuborish: bitta IP dan 10 daqiqada ko'pi bilan 30 ta
// (bitta o'yin 60–90 soniya davom etadi — halol o'yinchi bundan ko'p yubormaydi)
export const scoreLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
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

router.post('/score', scoreLimiter, submitScore);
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

export default router;
