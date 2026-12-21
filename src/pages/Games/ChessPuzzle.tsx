import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { Chess, type Move, type Square } from 'chess.js';
import { Lightbulb, RotateCcw, ChevronRight, Star, Sparkles, ExternalLink, Check, X, Loader2 } from 'lucide-react';
import MeshGradient from '../../components/ui/MeshGradient';
import GameHeader from '../../components/games/ui/GameHeader';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { fetchDailyChessPuzzle } from '../../services/chessPuzzleService';
import { CHESS_PUZZLES } from '../../games/chess/puzzles';
import { allRepliesMated, bestDefence, moveFromUci, parsePuzzlePgn, toUci, winningMoves, type Uci } from '../../games/chess/solver';
import { recordGameAnswer, markGameStart } from '../../lib/gameClass';

/** Yechiladigan masala: to'plamdan ("mat N yurishda") yoki chess.com kunlik masalasi (PGN yo'li) */
interface ActivePuzzle {
  id: string;
  title: string;
  theme: string;
  fen: string;
  mateIn?: number;
  keys?: Uci[];
  line?: Uci[];
  url?: string;
}

type Status = 'play' | 'thinking' | 'wrong' | 'solved';

const PROGRESS_KEY = 'hb_chess_puzzles';
const loadProgress = (): Record<string, number> => {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; } catch { return {}; }
};

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PROMO = ['q', 'r', 'b', 'n'] as const;
const FILES = 'abcdefgh';

const fromSet = (p: (typeof CHESS_PUZZLES)[number]): ActivePuzzle => ({ id: p.id, title: p.title, theme: p.theme, fen: p.fen, mateIn: p.mateIn, keys: p.keys });

function Piece({ type, color, ghost }: { type: string; color: 'w' | 'b'; ghost?: boolean }) {
  return (
    <span
      className={`pointer-events-none select-none leading-none ${ghost ? 'opacity-30' : ''}`}
      style={{
        fontFamily: '"Segoe UI Symbol","Noto Sans Symbols 2","Apple Symbols","DejaVu Sans",serif',
        fontSize: 'clamp(26px, 9vw, 54px)',
        color: color === 'w' ? '#ffffff' : '#1c1917',
        WebkitTextStroke: color === 'w' ? '1.4px #292524' : '0.6px #000',
        filter: color === 'w' ? 'drop-shadow(0 2px 1px rgba(0,0,0,.35))' : 'drop-shadow(0 2px 1px rgba(0,0,0,.25))',
      }}
    >
      {GLYPH[type]}{'︎'}
    </span>
  );
}

export const ChessPuzzle = () => {
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());
  const [daily, setDaily] = useState<ActivePuzzle | null>(null);
  const [dailyLoading, setDailyLoading] = useState(true);
  const [progress, setProgress] = useState<Record<string, number>>(loadProgress);
  const [active, setActive] = useState<ActivePuzzle>(() => {
    const p = loadProgress();
    return fromSet(CHESS_PUZZLES.find(x => !p[x.id]) || CHESS_PUZZLES[0]);
  });

  // O'yin holati
  const gameRef = useRef(new Chess(active.fen));
  const [fen, setFen] = useState(active.fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<Status>('play');
  const [playerMoves, setPlayerMoves] = useState(0);
  const [lineStep, setLineStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [hint, setHint] = useState<{ from: string; to?: string } | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number } | null>(null);
  const recorded = useRef(false);
  const justSelected = useRef(false); // bosish: pointerdown tanlaydi, keyingi click uni bekor qilmasin
  const timers = useRef<number[]>([]);
  const shake = useAnimationControls();

  const playerColor = useMemo(() => new Chess(active.fen).turn(), [active.fen]);
  const flipped = playerColor === 'b';

  const clearTimers = () => { timers.current.forEach(t => clearTimeout(t)); timers.current = []; };
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const start = useCallback((p: ActivePuzzle) => {
    clearTimers();
    gameRef.current = new Chess(p.fen);
    setActive(p);
    setFen(p.fen);
    setSelected(null); setLastMove(null); setHint(null); setPromo(null); setDrag(null);
    setStatus('play'); setPlayerMoves(0); setLineStep(0); setMistakes(0); setHints(0);
    recorded.current = false;
    markGameStart('chess-puzzle');
  }, []);

  useEffect(() => {
    markGameStart('chess-puzzle');
    fetchDailyChessPuzzle()
      .then(d => {
        const parsed = d.pgn ? parsePuzzlePgn(d.pgn, d.fen) : null;
        if (parsed) setDaily({ id: 'daily', title: d.title, theme: 'Chess.com kunlik masalasi', fen: parsed.fen, line: parsed.line, url: d.url });
      })
      .finally(() => setDailyLoading(false));
    return clearTimers;
  }, []);

  const record = (isCorrect: boolean) => {
    if (recorded.current) return;
    recorded.current = true;
    recordGameAnswer({ gameId: 'chess-puzzle', isCorrect, subject: 'Shaxmat', topic: active.theme });
  };

  const finish = () => {
    setStatus('solved');
    setSelected(null); setHint(null);
    record(mistakes === 0);
    gameSound.playVictory();
    const stars = mistakes === 0 && hints === 0 ? 3 : mistakes + hints <= 2 ? 2 : 1;
    finishStage('chess-puzzle', stars);
    setProgress(prev => {
      const next = { ...prev, [active.id]: Math.max(prev[active.id] || 0, stars) };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      return next;
    });
  };

  /** O'yinchi yurishi: qoidaga ko'ra to'g'rimi va masala yechimiga mosmi */
  const playMove = (uci: Uci) => {
    const c = gameRef.current;
    const m = moveFromUci(c, uci);
    if (!m) return;
    setSelected(null); setHint(null); setPromo(null);
    setLastMove({ from: m.from, to: m.to });
    setFen(c.fen());
    if (m.captured) gameSound.playCorrect(); else gameSound.playMove();

    if (c.isCheckmate()) { finish(); return; }

    let correct: boolean;
    if (active.line) correct = uci === active.line[lineStep];
    else if (playerMoves === 0) correct = Boolean(active.keys?.includes(uci));
    else {
      const remaining = (active.mateIn || 1) - playerMoves - 1;
      correct = remaining >= 1 && allRepliesMated(c, remaining);
    }

    if (!correct) {
      setStatus('wrong');
      setMistakes(x => x + 1);
      record(false);
      gameSound.playWrong();
      void shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } });
      later(() => {
        c.undo();
        setFen(c.fen());
        setLastMove(null);
        setStatus('play');
      }, 900);
      return;
    }

    setPlayerMoves(x => x + 1);
    // Kunlik masalada yo'l shu yurish bilan tugasa — yechildi
    if (active.line && lineStep + 1 >= active.line.length) { finish(); return; }

    setStatus('thinking');
    later(() => {
      let reply: Move | null = null;
      if (active.line) reply = moveFromUci(c, active.line[lineStep + 1]);
      else { const r = bestDefence(c); if (r) reply = c.move(r); }
      if (reply) {
        setLastMove({ from: reply.from, to: reply.to });
        if (reply.captured) gameSound.playCorrect(); else gameSound.playMove();
      }
      setFen(c.fen());
      setLineStep(s => s + 2);
      if (active.line && lineStep + 2 >= active.line.length) { finish(); return; }
      setStatus('play');
    }, 550);
  };

  const legalFrom = (sq: Square) => gameRef.current.moves({ square: sq, verbose: true });

  const tryMove = (from: Square, to: Square) => {
    const moves = legalFrom(from).filter(m => m.to === to);
    if (!moves.length) return false;
    if (moves.some(m => m.promotion)) { setPromo({ from, to }); return true; }
    playMove(from + to);
    return true;
  };

  const onSquare = (sq: Square) => {
    if (status !== 'play' || promo) return;
    if (justSelected.current) { justSelected.current = false; return; }
    const c = gameRef.current;
    const piece = c.get(sq);
    if (selected && selected !== sq && tryMove(selected, sq)) return;
    if (piece && piece.color === c.turn() && piece.color === playerColor) {
      setSelected(sq === selected ? null : sq);
      gameSound.playKey();
    } else setSelected(null);
  };

  // Sudrab yurish (sichqoncha va sensorli ekran)
  const onPointerDown = (e: React.PointerEvent, sq: Square) => {
    if (status !== 'play' || promo) return;
    const piece = gameRef.current.get(sq);
    if (!piece || piece.color !== playerColor || piece.color !== gameRef.current.turn()) return;
    if (selected !== sq) { setSelected(sq); justSelected.current = true; gameSound.playKey(); }
    setDrag({ from: sq, x: e.clientX, y: e.clientY });
  };
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag(d => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
    const up = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sq]') as HTMLElement | null;
      const to = el?.dataset.sq as Square | undefined;
      const from = drag.from;
      setDrag(null);
      if (to && to !== from) { justSelected.current = false; tryMove(from, to); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.from]);

  const showHint = () => {
    if (status !== 'play') return;
    const c = gameRef.current;
    let mv: Uci | undefined;
    if (active.line) mv = active.line[lineStep];
    else if (playerMoves === 0) mv = active.keys?.[0];
    else {
      const w = winningMoves(c, (active.mateIn || 1) - playerMoves);
      mv = w[0] && toUci(w[0]);
    }
    if (!mv) return;
    if (!hint) { setHint({ from: mv.slice(0, 2) }); setHints(h => h + 1); }
    else setHint({ from: mv.slice(0, 2), to: mv.slice(2, 4) });
    gameSound.playFlip();
  };

  const nextPuzzle = () => {
    const idx = CHESS_PUZZLES.findIndex(p => p.id === active.id);
    const after = [...CHESS_PUZZLES.slice(idx + 1), ...CHESS_PUZZLES.slice(0, Math.max(0, idx + 1))];
    const next = after.find(p => !progress[p.id]) || after[0];
    start(fromSet(next));
  };

  // Taxta
  const c = gameRef.current;
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  const targets = useMemo(() => new Set(selected ? legalFrom(selected).map(m => m.to) : []), [selected, fen]); // eslint-disable-line react-hooks/exhaustive-deps
  const checkSq = useMemo(() => {
    const g = new Chess(fen);
    if (!g.inCheck()) return null;
    for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === g.turn()) return p.square;
    return null;
  }, [fen]);

  const rows = flipped ? [...board].reverse().map(r => [...r].reverse()) : board;
  const solvedCount = CHESS_PUZZLES.filter(p => progress[p.id]).length;
  const sideLabel = playerColor === 'w' ? 'Oq' : 'Qora';
  const goal = active.line ? `${sideLabel} yuradi va yutadi` : `${sideLabel} yuradi · ${active.mateIn} yurishda mat`;

  return (
    <div className="min-h-screen text-slate-800 flex flex-col font-sans relative overflow-hidden bg-gradient-to-br from-[#FFFDF9] via-[#F8FAFC] to-[#EFF6FF]">
      <MeshGradient />
      <GameHeader gameId="chess-puzzle" muted={isMuted} onToggleMute={() => setIsMuted(gameSound.toggleMute())}>
        <span className="text-xs font-semibold text-slate-500">{solvedCount}/{CHESS_PUZZLES.length} yechildi</span>
      </GameHeader>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 gap-5 p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Taxta */}
        <div className="flex flex-col items-center">
          <div className="mb-3 w-full max-w-[560px]">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">{active.theme}</p>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{active.title}</h1>
            <p className="mt-0.5 flex items-center gap-2 text-sm text-slate-600">
              <span className={`inline-block h-3 w-3 rounded-full border border-slate-400 ${playerColor === 'w' ? 'bg-white' : 'bg-slate-900'}`} />
              {goal}
            </p>
          </div>

          <motion.div animate={shake} className="relative w-full max-w-[560px] touch-none rounded-2xl bg-[#4a5d3a] p-1.5 shadow-xl shadow-emerald-950/20 sm:p-2">
            <div className="grid aspect-square grid-cols-8 overflow-hidden rounded-xl">
              {rows.map((row, ri) => row.map((_, ci) => {
                const file = flipped ? 7 - ci : ci;
                const rank = flipped ? ri + 1 : 8 - ri;
                const sq = `${FILES[file]}${rank}` as Square;
                const p = c.get(sq) || null;
                const light = (file + rank) % 2 === 0;
                const isSel = selected === sq;
                const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
                const isTarget = targets.has(sq);
                const isHint = hint && (hint.from === sq || hint.to === sq);
                return (
                  <div
                    key={sq}
                    data-sq={sq}
                    onClick={() => onSquare(sq)}
                    onPointerDown={e => onPointerDown(e, sq)}
                    className="relative flex aspect-square items-center justify-center"
                    style={{ background: light ? '#ecebd3' : '#7a9a5a', cursor: p && p.color === playerColor && status === 'play' ? 'grab' : 'pointer' }}
                  >
                    {isLast && <span className="absolute inset-0 bg-amber-300/45" />}
                    {isSel && <span className="absolute inset-0 bg-amber-400/60" />}
                    {checkSq === sq && <span className="absolute inset-0" style={{ background: 'radial-gradient(circle, rgba(239,68,68,.85) 0%, rgba(239,68,68,.35) 55%, transparent 75%)' }} />}
                    {isHint && <span className="absolute inset-[6%] animate-pulse rounded-lg ring-4 ring-sky-500/80" />}
                    {ci === 0 && <span className={`absolute left-1 top-0.5 text-xs font-bold ${light ? 'text-[#7a9a5a]' : 'text-[#ecebd3]'}`}>{rank}</span>}
                    {ri === 7 && <span className={`absolute bottom-0.5 right-1 text-xs font-bold ${light ? 'text-[#7a9a5a]' : 'text-[#ecebd3]'}`}>{FILES[file]}</span>}
                    {p && <span className="relative z-10 flex items-center justify-center"><Piece type={p.type} color={p.color} ghost={drag?.from === sq} /></span>}
                    {isTarget && (p
                      ? <span className="absolute inset-[4%] z-20 rounded-full border-[5px] border-slate-900/25" />
                      : <span className="absolute z-20 h-[28%] w-[28%] rounded-full bg-slate-900/25" />)}
                  </div>
                );
              }))}
            </div>

            {/* Farzinlikka chiqish: figura tanlash */}
            {promo && (
              <div className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-slate-900/40 backdrop-blur-[1px]">
                <div className="flex gap-2 rounded-2xl bg-white p-3 shadow-2xl">
                  {PROMO.map(t => (
                    <button key={t} onClick={() => playMove(promo.from + promo.to + t)} className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-100 hover:bg-amber-100 cursor-pointer">
                      <Piece type={t} color={playerColor} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>

          {drag && (
            <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2" style={{ left: drag.x, top: drag.y }}>
              {(() => { const p = c.get(drag.from); return p ? <Piece type={p.type} color={p.color} /> : null; })()}
            </div>
          )}

          {/* Holat va tugmalar */}
          <div className="mt-3 w-full max-w-[560px]">
            <motion.div
                key={status}
                initial={{ opacity: 0.4, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
                  status === 'solved' ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : status === 'wrong' ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-700'}`}
              >
                {status === 'solved' && <><Check className="h-4 w-4" /> Ajoyib! Masala yechildi
                  <span className="ml-auto flex">{[1, 2, 3].map(i => <Star key={i} className={`h-4 w-4 ${i <= (mistakes === 0 && hints === 0 ? 3 : mistakes + hints <= 2 ? 2 : 1) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />)}</span></>}
                {status === 'wrong' && <><X className="h-4 w-4" /> Bu yurish yechim emas — yana urinib ko'ring</>}
                {status === 'thinking' && <><Loader2 className="h-4 w-4 animate-spin" /> Raqib javob bermoqda...</>}
                {status === 'play' && (playerMoves === 0 ? <>Eng kuchli yurishni toping</> : <><Check className="h-4 w-4 text-emerald-600" /> To'g'ri! Davom eting</>)}
              </motion.div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button onClick={showHint} disabled={status !== 'play'} className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 py-3 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 cursor-pointer">
                <Lightbulb className="h-4 w-4" /> {hint ? 'Yurishni ko\'rsat' : 'Maslahat'}
              </button>
              <button onClick={() => start(active)} className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer">
                <RotateCcw className="h-4 w-4" /> Qaytadan
              </button>
              <button onClick={nextPuzzle} className={`flex items-center justify-center gap-1.5 rounded-xl py-3 text-sm font-semibold transition cursor-pointer ${status === 'solved' ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                Keyingi <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Masalalar ro'yxati */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700"><Sparkles className="h-3.5 w-3.5" /> Kunlik masala</p>
            {dailyLoading ? (
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Yuklanmoqda...</p>
            ) : daily ? (
              <>
                <p className="mt-1 truncate font-semibold text-slate-900">{daily.title}</p>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => start(daily)} className={`flex-1 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer ${active.id === 'daily' ? 'bg-amber-100 text-amber-900' : 'bg-slate-900 text-white hover:bg-black'}`}>
                    {progress.daily ? 'Qayta yechish' : active.id === 'daily' ? 'Hozir ochiq' : 'Yechish'}
                  </button>
                  {daily.url && (
                    <a href={daily.url} target="_blank" rel="noreferrer" className="flex items-center justify-center rounded-xl border border-slate-200 px-3 text-slate-500 hover:text-slate-800" title="Chess.com da ochish">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-500">Bugun yuklab bo'lmadi — pastdagi masalalarni yeching.</p>
            )}
          </div>

          {[1, 2, 3].map(n => (
            <div key={n} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-sm font-semibold text-slate-900">{n} yurishda mat</p>
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {CHESS_PUZZLES.filter(p => p.mateIn === n).map((p, i) => {
                  const stars = progress[p.id] || 0;
                  const isActive = active.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => start(fromSet(p))}
                      title={`${p.title} · ${p.theme}`}
                      className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-xs font-bold transition cursor-pointer ${
                        isActive ? 'bg-slate-900 text-white' : stars ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                    >
                      {i + 1}
                      {stars > 0 && <span className="text-xs leading-none text-amber-700">{'★'.repeat(stars)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
};

export default ChessPuzzle;
