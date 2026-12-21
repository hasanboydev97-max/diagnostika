import { describe, it, expect } from 'vitest';
import { rankOverall } from '../../server/controllers/gamesController.js';

describe('umumiy reyting', () => {
  it("har o'yin balli o'sha o'yin rekordiga nisbatan 1000 gacha, o'yinlar bo'yicha qo'shiladi", () => {
    const rows = rankOverall([
      { playerName: 'ALI', gameId: 'globe-pin', score: 8000 },
      { playerName: 'VALI', gameId: 'globe-pin', score: 4000 },
      { playerName: 'VALI', gameId: 'word-blast', score: 300 },
      { playerName: 'ALI', gameId: 'word-blast', score: 150 },
    ]);
    expect(rows).toEqual([
      { playerName: 'ALI', points: 1500, games: 2 },
      { playerName: 'VALI', points: 1500, games: 2 },
    ]);
  });

  it("ko'proq o'yin o'ynagan teng ochkoda yuqorida, nol ball hisoblanmaydi", () => {
    const rows = rankOverall([
      { playerName: 'A', gameId: 'penalty', score: 1000 },
      { playerName: 'B', gameId: 'penalty', score: 500 },
      { playerName: 'B', gameId: 'pc-build', score: 600 },
      { playerName: 'C', gameId: 'pc-build', score: 0 },
    ]);
    expect(rows.map(r => r.playerName)).toEqual(['B', 'A']);
    expect(rows[0]).toEqual({ playerName: 'B', points: 1500, games: 2 });
  });
});
