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
