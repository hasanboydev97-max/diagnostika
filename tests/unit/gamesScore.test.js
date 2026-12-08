/**
 * O'yinlar reytingi: soxta ball, noma'lum o'yin, yomon ism va so'rovlar chegarasi.
 * MongoDB talab qilinmaydi — GameRecord modeli mock qilinadi.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const saved = [];

vi.mock('../../server/models/GameRecord.js', () => ({
  default: {
    findOneAndUpdate: vi.fn(async (filter, update) => {
      saved.push({ ...filter, score: update.$max.score });
      return { ...filter, score: update.$max.score };
    }),
    findOne: vi.fn(async () => null),
    find: vi.fn(() => ({ sort: () => ({ limit: () => ({ select: async () => [] }) }) })),
  },
}));

const { validateScoreSubmission, GAME_MAX_SCORES, ALLOWED_GAME_IDS } = await import('../../server/config/games.js');
const { default: gamesRoutes, scoreLimiter } = await import('../../server/routes/gamesRoutes.js');
const resetLimiter = () => ['127.0.0.1', '::1', '::ffff:127.0.0.1', '::ffff:127.0.0.0/120', '::1/56'].forEach(ip => ['', 'ALI', 'VALI', 'HACKER'].forEach(n => scoreLimiter.resetKey(n ? `${ip}:${n}` : ip)));

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/games', gamesRoutes);
  return app;
};

describe('validateScoreSubmission', () => {
  it("to'g'ri natijani qabul qiladi va ismni tozalaydi", () => {
    const r = validateScoreSubmission({ playerName: "  ali   o'g'li ", gameId: 'english-words', score: 120 });
    expect(r).toEqual({ ok: true, value: { playerName: "ALI O'G'LI", gameId: 'english-words', score: 120 } });
  });

  it('kirill va bitta harfli ismni qabul qiladi', () => {
    expect(validateScoreSubmission({ playerName: 'Алишер', gameId: 'russian-words', score: 10 }).ok).toBe(true);
    expect(validateScoreSubmission({ playerName: 'A', gameId: 'word-blast', score: 10 }).ok).toBe(true);
  });

  it('soxta katta ballni rad etadi', () => {
    for (const gameId of ALLOWED_GAME_IDS) {
      expect(validateScoreSubmission({ playerName: 'Ali', gameId, score: 999999 }).ok).toBe(false);
      expect(validateScoreSubmission({ playerName: 'Ali', gameId, score: GAME_MAX_SCORES[gameId] }).ok).toBe(true);
      expect(validateScoreSubmission({ playerName: 'Ali', gameId, score: GAME_MAX_SCORES[gameId] + 1 }).ok).toBe(false);
    }
  });

  it("manfiy, kasr, matnli ballni va noma'lum o'yinni rad etadi", () => {
    expect(validateScoreSubmission({ playerName: 'Ali', gameId: 'english-words', score: -1 }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: 'Ali', gameId: 'english-words', score: 10.5 }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: 'Ali', gameId: 'english-words', score: '100' }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: 'Ali', gameId: 'hack-game', score: 10 }).ok).toBe(false);
  });

  it("HTML, juda uzun yoki bo'sh ismni rad etadi", () => {
    expect(validateScoreSubmission({ playerName: '<script>x</script>', gameId: 'english-words', score: 1 }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: 'A'.repeat(31), gameId: 'english-words', score: 1 }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: '   ', gameId: 'english-words', score: 1 }).ok).toBe(false);
    expect(validateScoreSubmission({ playerName: { $ne: null }, gameId: 'english-words', score: 1 }).ok).toBe(false);
  });
});

describe('POST /api/games/score', () => {
  beforeEach(() => { saved.length = 0; resetLimiter(); });

  it("to'g'ri natijani saqlaydi", async () => {
    const res = await request(makeApp()).post('/api/games/score').send({ playerName: 'Vali', gameId: 'match-master', score: 400 });
    expect(res.status).toBe(200);
    expect(saved).toEqual([{ playerName: 'VALI', gameId: 'match-master', score: 400 }]);
  });

  it('score: 999999 rad etiladi va bazaga yozilmaydi', async () => {
    const res = await request(makeApp()).post('/api/games/score').send({ playerName: 'Hacker', gameId: 'english-words', score: 999999 });
    expect(res.status).toBe(400);
    expect(saved).toEqual([]);
  });

  it("noma'lum o'yin reytingi so'ralsa 400 qaytadi", async () => {
    const res = await request(makeApp()).get('/api/games/leaderboard/not-a-game');
    expect(res.status).toBe(400);
  });

  it("bitta o'yinchi 30 tadan ko'p natija yuborsa 429, lekin shu IP dagi sinfdoshi bloklanmaydi", async () => {
    const app = makeApp();
    const send = name => request(app).post('/api/games/score').send({ playerName: name, gameId: 'word-blast', score: 10 });
    for (let i = 0; i < 30; i++) expect((await send('Ali')).status).toBe(200);
    expect((await send('Ali')).status).toBe(429);
    // Maktabda butun sinf bitta tashqi IP dan chiqadi — boshqa o'quvchi yuborishda davom etadi
    expect((await send('Vali')).status).toBe(200);
  });
});
