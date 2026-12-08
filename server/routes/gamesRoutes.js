import express from 'express';
import rateLimit from 'express-rate-limit';
import { submitScore, getLeaderboard } from '../controllers/gamesController.js';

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

router.post('/score', scoreLimiter, submitScore);
router.get('/leaderboard/:gameId', getLeaderboard);

export default router;
