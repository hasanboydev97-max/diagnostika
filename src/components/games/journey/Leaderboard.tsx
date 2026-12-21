import { useEffect, useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { GAMES } from '../ui/gameCatalog';
import { fetchClassLeaderboard, type GameClassSession } from '../../../lib/gameClass';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
/** Serverda reyting yuritiladigan o'yinlar (server/config/games.js dagi GAME_SCORE_RULES) */
const RANKED = ['english-words', 'russian-words', 'formula-chain', 'match-master', 'mistake-inspector', 'word-blast', 'penalty', 'globe-pin', 'pc-build'];

interface Row { name: string; value: number; sub?: string; me: boolean }
type Board = 'overall' | 'class' | string;

const MEDALS = ['#F5B301', '#A9B4C4', '#C47A3D'];

async function fetchOverall(): Promise<{ playerName: string; points: number; games: number }[]> {
  const r = await fetch(`${API_URL}/games/leaderboard`);
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

interface Props { me: string; student: GameClassSession | null }

export default function Leaderboard({ me, student }: Props) {
  const [board, setBoard] = useState<Board>(student ? 'class' : 'overall');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const myName = me.trim().toUpperCase();

  useEffect(() => {
    let alive = true;
    setRows(null); setError(false);
    const load = async (): Promise<Row[]> => {
      if (board === 'overall') {
        return (await fetchOverall()).map(r => ({ name: r.playerName, value: r.points, sub: `${r.games} ta o'yin`, me: r.playerName === myName }));
      }
      if (board === 'class') {
        return (await fetchClassLeaderboard()).map(r => ({ name: r.name, value: r.correct, sub: `${r.accuracy}% aniqlik`, me: r.me }));
      }
      const res = await fetch(`${API_URL}/games/leaderboard/${board}`);
      if (!res.ok) throw new Error(String(res.status));
      const list: { playerName: string; score: number }[] = await res.json();
      return list.map(r => ({ name: r.playerName, value: r.score, me: r.playerName === myName }));
    };
    load().then(r => alive && setRows(r)).catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [board, myName]);

  const unit = board === 'overall' ? 'ochko' : board === 'class' ? "to'g'ri" : 'ball';
  const mine = useMemo(() => rows?.findIndex(r => r.me) ?? -1, [rows]);
  const podium = rows?.slice(0, 3) ?? [];

  const chips: { id: Board; label: string }[] = [
    ...(student ? [{ id: 'class', label: `${student.className} sinfi` }] : []),
    { id: 'overall', label: 'Umumiy' },
    ...RANKED.map(id => ({ id, label: GAMES.find(g => g.id === id)?.title || id })),
  ];

  return (
    <div className="pb-24">
      <h2 className="font-display text-3xl font-semibold tracking-tight text-graphite">Reyting</h2>
      <p className="mt-1 max-w-prose text-base text-muted">
        {board === 'overall' ? "Har o'yinda eng yaxshi natijangiz shu o'yin rekordiga nisbatan 1000 ochkogacha hisoblanadi va qo'shiladi."
          : board === 'class' ? "Sinfdoshlar orasida to'g'ri javoblar soni bo'yicha."
            : "Shu o'yindagi eng yaxshi natijalar."}
      </p>

      <div role="tablist" aria-label="Reyting turi" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {chips.map(c => (
          <button key={c.id} role="tab" aria-selected={board === c.id} type="button" onClick={() => setBoard(c.id)}
            className={`shrink-0 rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer ${board === c.id ? 'border-ink bg-ink text-white' : 'border-line bg-white text-graphite hover:border-muted'}`}>
            {c.label}
          </button>
        ))}
      </div>

      {error && <p className="mt-8 rounded-2xl border-2 border-pen/30 bg-pen-soft p-4 text-base text-pen" role="alert">Reyting yuklanmadi. Internetni tekshirib, boshqa turini tanlab qayta ochib ko'ring.</p>}
      {!error && !rows && <div className="mt-8 space-y-2" aria-busy="true" aria-label="Yuklanmoqda">{[0, 1, 2, 3].map(i => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white" />)}</div>}
      {rows && rows.length === 0 && (
        <div className="mt-8 rounded-[22px] border-2 border-dashed border-line bg-white p-8 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[#F5B301]" aria-hidden="true" />
          <p className="mt-3 text-lg font-semibold text-graphite">Hali natija yo'q</p>
          <p className="mt-1 text-base text-muted">Birinchi bo'lib o'ynang, ismingiz shu yerda chiqadi.</p>
        </div>
      )}

      {rows && rows.length > 0 && (
        <>
          {/* Shohsupa: 2 — 1 — 3 */}
          <div className="mt-8 grid grid-cols-3 items-end gap-2 sm:gap-4" aria-hidden="true">
            {[1, 0, 2].map(i => {
              const r = podium[i];
              const h = ['h-32', 'h-24', 'h-20'][i];
              return (
                <div key={i} className="flex min-w-0 flex-col items-center">
                  {r && (
                    <>
                      <span className="flex h-12 w-12 items-center justify-center rounded-full font-display text-lg font-semibold text-white" style={{ backgroundColor: MEDALS[i] }}>{r.name.charAt(0)}</span>
                      <p className={`mt-2 w-full truncate text-center text-sm font-semibold ${r.me ? 'text-ink' : 'text-graphite'}`}>{r.name}</p>
                      <p className="text-sm tabular-nums text-muted">{r.value.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')}</p>
                    </>
                  )}
                  <div className={`mt-2 flex w-full ${h} items-start justify-center rounded-t-2xl pt-2 font-display text-2xl font-semibold text-white`} style={{ backgroundColor: r ? MEDALS[i] : '#E3E8F0' }}>{i + 1}</div>
                </div>
              );
            })}
          </div>

          <ol className="mt-4 overflow-hidden rounded-[22px] border-2 border-line bg-white">
            {rows.slice(0, 50).map((r, i) => (
              <li key={`${r.name}-${i}`} className={`flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 ${r.me ? 'bg-ink-soft' : ''}`} aria-current={r.me || undefined}>
                <span className="w-7 text-right font-display text-lg font-semibold tabular-nums" style={{ color: i < 3 ? MEDALS[i] : '#5B6472' }}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-base font-semibold ${r.me ? 'text-ink' : 'text-graphite'}`}>{r.name}{r.me && ' (siz)'}</span>
                  {r.sub && <span className="block text-sm text-muted">{r.sub}</span>}
                </span>
                <span className="text-base font-semibold tabular-nums text-graphite">{r.value.toLocaleString('ru-RU').replace(/\u00a0/g, ' ')} <span className="text-sm font-normal text-muted">{unit}</span></span>
              </li>
            ))}
          </ol>
          {mine === -1 && myName && <p className="mt-3 text-sm text-muted">Siz bu ro'yxatda hali yo'qsiz. O'yinni oxirigacha o'ynang, natijangiz shu yerga tushadi.</p>}
        </>
      )}
    </div>
  );
}

/** O'ng ustundagi qisqa reyting: umumiy top 5 */
export function LeaderboardPeek({ me, onOpen }: { me: string; onOpen: () => void }) {
  const [rows, setRows] = useState<{ playerName: string; points: number }[] | null>(null);
  const myName = me.trim().toUpperCase();
  useEffect(() => { fetchOverall().then(setRows).catch(() => setRows([])); }, []);
  return (
    <div className="rounded-[22px] border-2 border-line bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-graphite">Reyting</h3>
        <button type="button" onClick={onOpen} className="rounded-lg px-2 py-1 text-sm font-semibold text-ink hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">Hammasi</button>
      </div>
      {!rows && <div className="mt-3 h-24 animate-pulse rounded-xl bg-paper" />}
      {rows && rows.length === 0 && <p className="mt-2 text-sm text-muted">Hali natija yo'q. Birinchi bo'ling.</p>}
      {rows && rows.length > 0 && (
        <ol className="mt-3 space-y-2">
          {rows.slice(0, 5).map((r, i) => (
            <li key={r.playerName} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${r.playerName === myName ? 'bg-ink-soft' : ''}`}>
              <span className="w-5 text-right font-display font-semibold" style={{ color: i < 3 ? MEDALS[i] : '#5B6472' }}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-graphite">{r.playerName}</span>
              <span className="text-sm tabular-nums text-muted">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

