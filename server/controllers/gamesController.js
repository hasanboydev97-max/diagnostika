import GameRecord from '../models/GameRecord.js';
import { validateScoreSubmission, ALLOWED_GAME_IDS } from '../config/games.js';

// ─── POST /api/games/score ─────────────────────────────────────────────────
// Submit a score. Uses findOneAndUpdate with upsert so a player's personal
// best is always stored as a single document — no duplicates possible even
// under race conditions.
export const submitScore = async (req, res) => {
  try {
    // Tekshiruv: ruxsat etilgan o'yin, toza ism, butun son ball va o'yin uchun maksimal chegara
    const check = validateScoreSubmission(req.body);
    if (!check.ok) return res.status(check.status).json({ message: check.message });
    const { playerName: name, gameId: gid, score } = check.value;

    // Atomic upsert: create if not exists, update only if new score is higher.
    // $max operator guarantees we never overwrite a higher existing score.
    const record = await GameRecord.findOneAndUpdate(
      { playerName: name, gameId: gid },
      {
        $max: { score },
        $setOnInsert: { playerName: name, gameId: gid },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );

    const isNewRecord = record.score === score;
    return res.status(200).json({
      message: isNewRecord ? 'Yangi rekord o\'rnatildi!' : 'Natija saqlandi.',
      record,
    });

  } catch (error) {
    // Duplicate key on upsert is a race condition — harmless, just re-fetch
    if (error.code === 11000) {
      const check = validateScoreSubmission(req.body);
      const existing = check.ok
        ? await GameRecord.findOne({ playerName: check.value.playerName, gameId: check.value.gameId })
        : null;
      return res.status(200).json({ message: 'Natija saqlandi.', record: existing });
    }
    console.error('[Games] submitScore error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// ─── GET /api/games/leaderboard/:gameId ───────────────────────────────────
// Return top 100 players for the given game, sorted by score desc.
export const getLeaderboard = async (req, res) => {
  try {
    const { gameId } = req.params;

    if (typeof gameId !== 'string' || !ALLOWED_GAME_IDS.includes(gameId.trim())) {
      return res.status(400).json({ message: "Noma'lum o'yin" });
    }

    const leaderboard = await GameRecord
      .find({ gameId: gameId.trim() })
      .sort({ score: -1 })
      .limit(100)
      .select('playerName score createdAt updatedAt');

    return res.status(200).json(leaderboard);
  } catch (error) {
    console.error('[Games] getLeaderboard error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// ─── GET /api/games/leaderboard ───────────────────────────────────────────
// Umumiy reyting: o'yinlar balli bir-biriga teng emas (globus 10 000 gacha, so'zlar bir necha yuz),
// shuning uchun har o'yinda o'yinchi balli o'sha o'yindagi eng yaxshi natijaga nisbatan 0–1000 ga keltiriladi
// va o'yinlar bo'yicha qo'shiladi. Ko'p o'yinda yaxshi o'ynagan yuqoriga chiqadi.
export function rankOverall(records, limit = 100) {
  const top = {};
  for (const r of records) top[r.gameId] = Math.max(top[r.gameId] || 0, r.score);
  const players = new Map();
  for (const r of records) {
    if (!(r.score > 0) || !top[r.gameId]) continue;
    const p = players.get(r.playerName) || { playerName: r.playerName, points: 0, games: 0 };
    p.points += Math.round((1000 * r.score) / top[r.gameId]);
    p.games += 1;
    players.set(r.playerName, p);
  }
  return [...players.values()]
    .sort((a, b) => b.points - a.points || b.games - a.games || a.playerName.localeCompare(b.playerName))
    .slice(0, limit);
}

export const getOverallLeaderboard = async (_req, res) => {
  try {
    const records = await GameRecord
      .find({ gameId: { $in: ALLOWED_GAME_IDS }, score: { $gt: 0 } })
      .select('playerName gameId score -_id')
      .limit(50000)
      .lean();
    return res.status(200).json(rankOverall(records));
  } catch (error) {
    console.error('[Games] getOverallLeaderboard error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};
