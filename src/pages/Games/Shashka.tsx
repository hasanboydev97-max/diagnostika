import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Star, Lock, Play, Crown, HeartCrack, Handshake, Lightbulb, Swords, RotateCcw, Bot, User,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import MeshGradient from '../../components/ui/MeshGradient';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';
import GameIcon from '../../components/games/ui/GameIcon';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import {
  initialBoard, legalMoves, applyMove, chooseMove, gameResult, countPieces, isQuietKingMove,
  SIZE, type Board, type Move, type Pos, type Side, type Piece,
} from '../../games/shashka/engine';
import { defaultPlayerName } from '../../lib/gameClass';

/* ─────────────────────────────────────────────────────────────────────────────
 * Shashka — o'zbek/rus qoidalari (ketma-ket urish, uzoq yuradigan dama, majburiy urish).
 * Qoidalar va sun'iy intellekt: src/games/shashka/engine.ts
 * ──────────────────────────────────────────────────────────────────────────── */

const STAGES = [
  { level: 1, name: "Boshlang'ich", description: "Raqib ba'zan xato qiladi — qoidalarni o'rganing" },
  { level: 2, name: 'Havaskor', description: "Bir yurish oldinni ko'radi" },
  { level: 3, name: 'Taktik', description: "To'rt yurish oldinni hisoblaydi" },
  { level: 4, name: 'Usta', description: 'Chuqur hisob, xato qilmaydi' },
  { level: 5, name: 'Grossmeyster', description: "Eng kuchli raqib — har bir yurishni puxta o'ylaydi" },
];
const STORAGE = 'hb_shashka_stages';
const HOP_MS = 240;
const FILES = 'abcdefgh';
const sq = (p: Pos) => `${FILES[p.c]}${SIZE - p.r}`;
const same = (a: Pos | null | undefined, b: Pos | null | undefined) => !!a && !!b && a.r === b.r && a.c === b.c;

type Phase = 'stage_select' | 'playing' | 'victory' | 'defeat' | 'draw';

/** Yurish jarayoni (o'yinchi zanjirni bosqichma-bosqich bosadi yoki AI sakrashlari animatsiyasi) */
interface InProgress { origin: Pos; candidates: Move[]; step: number }

export default function Shashka() {
  const [phase, setPhase] = useState<Phase>('stage_select');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [level, setLevel] = useState(1);
  const [progress, setProgress] = useState<{ unlocked: number; stars: Record<number, number> }>(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE) || 'null');
      return { unlocked: s?.unlockedStageLevel || 1, stars: s?.stageStars || {} };
    } catch {
      return { unlocked: 1, stars: {} };
    }
  });
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());

  const [board, setBoard] = useState<Board>(initialBoard);
  const [turn, setTurn] = useState<Side>('w');
  const [quietPlies, setQuietPlies] = useState(0);
  const [selection, setSelection] = useState<InProgress | null>(null);
  const [aiHop, setAiHop] = useState<InProgress | null>(null);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [hint, setHint] = useState<Move | null>(null);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [message, setMessage] = useState("Oq donalar sizniki. Birinchi yurish — sizdan.");
  const [earnedStars, setEarnedStars] = useState(0);
  const thinking = turn === 'b' && phase === 'playing';
  const gameIdRef = useRef(0);

  const playerMoves = useMemo(() => (turn === 'w' && phase === 'playing' ? legalMoves(board, 'w') : []), [board, turn, phase]);
  const mustCapture = playerMoves.length > 0 && playerMoves[0].captured.length > 0;
  const movablePieces = useMemo(() => new Set(playerMoves.map(m => `${m.from.r},${m.from.c}`)), [playerMoves]);
  const counts = useMemo(() => countPieces(board), [board]);

  // ─── Ko'rinadigan taxta: yurish jarayonida dona joriy katakda, urilganlar "arvoh" ───
  const active = selection || aiHop;
  const { display, ghosts } = useMemo(() => {
    if (!active || active.step === 0) return { display: board, ghosts: new Set<string>() };
    const m = active.candidates[0];
    const d = board.map(row => row.slice());
    const piece = d[active.origin.r][active.origin.c];
    const at = m.path[active.step - 1];
    d[active.origin.r][active.origin.c] = null;
    d[at.r][at.c] = piece;
    return { display: d, ghosts: new Set(m.captured.slice(0, active.step).map(p => `${p.r},${p.c}`)) };
  }, [board, active]);

  const pieces = useMemo(() => {
    const list: { piece: Piece; r: number; c: number }[] = [];
    display.forEach((row, r) => row.forEach((p, c) => { if (p) list.push({ piece: p, r, c }); }));
    return list;
  }, [display]);

  // ─── Yurishni yakunlash va natijani tekshirish ───
  const finishGame = useCallback((result: 'w' | 'b' | 'draw', finalBoard: Board) => {
    if (result === 'w') {
      const left = countPieces(finalBoard).w;
      const stars = left >= 8 ? 3 : left >= 5 ? 2 : 1;
      setEarnedStars(stars);
      setProgress(prev => {
        const next = {
          unlocked: Math.max(prev.unlocked, Math.min(STAGES.length, level + 1)),
          stars: { ...prev.stars, [level]: Math.max(prev.stars[level] || 0, stars) },
        };
        try { localStorage.setItem(STORAGE, JSON.stringify({ unlockedStageLevel: next.unlocked, stageStars: next.stars })); } catch { /* yopiq */ }
        return next;
      });
      gameSound.playVictory();
      finishStage('shashka', stars);
      confetti({ particleCount: 140, spread: 90, origin: { y: 0.55 } });
      setPhase('victory');
    } else if (result === 'b') {
      gameSound.playGameOver();
      finishStage('shashka', 0);
      setPhase('defeat');
    } else {
      gameSound.playStart();
      setPhase('draw');
    }
  }, [level]);

  const commitMove = useCallback((m: Move, side: Side) => {
    const before = board;
    const after = applyMove(before, m);
    const quiet = isQuietKingMove(before, m) ? quietPlies + 1 : 0;
    setBoard(after);
    setLastMove(m);
    setSelection(null);
    setAiHop(null);
    setHint(null);
    setQuietPlies(quiet);

    const promoted = m.promotes && !before[m.from.r][m.from.c]?.king;
    if (promoted) gameSound.playCombo(4);

    const next: Side = side === 'w' ? 'b' : 'w';
    const result = gameResult(after, next, quiet);
    if (result) { finishGame(result, after); return; }

    if (side === 'w') {
      setMessage(promoted ? "Dama! Endi u diagonal bo'ylab uzoqqa yuradi." : m.captured.length > 1
        ? `Ajoyib! Bir yurishda ${m.captured.length} ta dona urildi.` : 'Raqib o\'ylamoqda…');
    } else {
      const playerNext = legalMoves(after, 'w');
      setMessage(m.captured.length
        ? `Raqib ${m.captured.length} ta donangizni urdi. Diqqatli bo'ling!`
        : playerNext[0]?.captured.length ? 'Urish majburiy — belgilangan donalardan biri bilan uring.' : 'Sizning navbatingiz.');
    }
    setTurn(next);
  }, [board, quietPlies, finishGame]);

  // ─── Raqib (AI) yurishi: hisoblash, keyin sakrashlarni birma-bir ko'rsatish ───
  useEffect(() => {
    if (turn !== 'b' || phase !== 'playing') return;
    const gid = gameIdRef.current;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const m = chooseMove(board, 'b', level);
      if (cancelled || gid !== gameIdRef.current) return;
      if (!m) { finishGame('w', board); return; }
      for (let i = 1; i <= m.path.length; i++) {
        if (cancelled || gid !== gameIdRef.current) return;
        setAiHop({ origin: m.from, candidates: [m], step: i });
        if (m.captured.length) gameSound.playCorrect(); else gameSound.playMove();
        await new Promise(r => setTimeout(r, HOP_MS));
      }
      if (!cancelled && gid === gameIdRef.current) commitMove(m, 'b');
    }, 380);
    return () => { cancelled = true; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, phase]);

  // ─── O'yinchi bosishi ───
  const onSquare = (r: number, c: number) => {
    if (phase !== 'playing' || turn !== 'w' || aiHop) return;
    const pos = { r, c };

    // Zanjir davomida: keyingi tushish katagi
    if (selection) {
      const next = selection.candidates.filter(m => same(m.path[selection.step], pos));
      if (next.length) {
        const step = selection.step + 1;
        if (next[0].captured.length) gameSound.playCorrect(); else gameSound.playMove();
        const done = next.find(m => m.path.length === step);
        if (done && next.every(m => m.path.length === step)) { commitMove(done, 'w'); return; }
        setSelection({ origin: selection.origin, candidates: next, step });
        setMessage('Urishni davom ettiring — keyingi katakni tanlang.');
        return;
      }
      // Zanjir boshlangan bo'lsa — boshqa donani tanlab bo'lmaydi
      if (selection.step > 0) { setMessage('Urish zanjiri tugamagan — davom ettiring.'); return; }
    }

    const piece = board[r][c];
    if (piece?.side === 'w') {
      const own = playerMoves.filter(m => same(m.from, pos));
      if (!own.length) {
        setSelection(null);
        setMessage(mustCapture ? 'Urish majburiy — urish mumkin bo\'lgan donalar belgilangan.' : "Bu donaning yo'li to'silgan.");
        gameSound.playKey();
        return;
      }
      gameSound.playKey();
      setSelection({ origin: pos, candidates: own, step: 0 });
      setHint(null);
      setMessage(own[0].captured.length ? 'Urish uchun yashil halqali katakni tanlang.' : 'Qayerga yurasiz? Nuqtali katakni tanlang.');
      return;
    }
    setSelection(null);
  };

  const startStage = (lvl: number) => {
    if (!playerName.trim()) { toast.error('Ismingizni kiriting'); return; }
    gameIdRef.current++;
    setLevel(lvl);
    setBoard(initialBoard());
    setTurn('w');
    setQuietPlies(0);
    setSelection(null);
    setAiHop(null);
    setLastMove(null);
    setHint(null);
    setHintsLeft(3);
    setMessage("Oq donalar sizniki. Birinchi yurish — sizdan.");
    gameSound.playStart();
    setPhase('playing');
  };

  const askHint = () => {
    if (!hintsLeft || turn !== 'w' || selection?.step) return;
    const m = chooseMove(board, 'w', 4, () => 0.5);
    if (!m) return;
    setHint(m);
    setHintsLeft(h => h - 1);
    setSelection(null);
    setMessage(`Maslahat: ${sq(m.from)} → ${m.path.map(sq).join(' → ')}`);
  };

  // Tanlangan dona uchun keyingi katak(lar)
  const targets = useMemo(() => {
    if (!selection) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    for (const m of selection.candidates) {
      const p = m.path[selection.step];
      if (p) map.set(`${p.r},${p.c}`, m.captured.length > 0);
    }
    return map;
  }, [selection]);

  const pct = (n: number) => `${(n / SIZE) * 100}%`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-br from-[#FFFDF9] via-[#F8FAFC] to-[#EFF6FF] font-sans text-slate-800">
      <MeshGradient />
      <GameHeader gameId="shashka" muted={isMuted} onToggleMute={() => setIsMuted(gameSound.toggleMute())}>
        {phase === 'playing' && (
          <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" />}>{(12 - counts.b) * 20} ball</HeaderStat>
        )}
      </GameHeader>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center p-4 md:p-6">
        <AnimatePresence mode="wait">
          {/* ─── Bosqich tanlash ─── */}
          {phase === 'stage_select' && (
            <motion.section key="select" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
              className="w-full max-w-2xl rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-[0_24px_60px_-30px_rgba(15,23,42,0.35)] backdrop-blur-xl md:p-10">
              <div className="mb-8 text-center">
                <GameIcon gameId="shashka" size="xl" className="mx-auto mb-4" />
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">Shashka</h1>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  O'zbek shashkasi qoidalari: urish majburiy, ketma-ket urish, dama diagonal bo'ylab uzoqqa yuradi.
                </p>
              </div>

              <label className="mx-auto mb-8 block max-w-md">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">Ismingiz</span>
                <input value={playerName} onChange={e => setPlayerName(e.target.value)} maxLength={30} placeholder="Ism va familiya"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none transition focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100" />
              </label>

              <ol className="space-y-2.5">
                {STAGES.map(st => {
                  const open = st.level <= progress.unlocked;
                  const stars = progress.stars[st.level] || 0;
                  return (
                    <li key={st.level} className={`flex items-center gap-3 sm:gap-4 rounded-2xl border p-3 sm:p-3.5 transition ${open ? 'border-slate-200 bg-white hover:border-orange-200 hover:shadow-sm' : 'border-slate-100 bg-slate-50/70 opacity-60'}`}>
                      <div className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${open ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm' : 'bg-slate-200 text-slate-400'}`}>
                        {open ? st.level : <Lock className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{st.name}</p>
                        <p className="line-clamp-2 text-xs text-slate-500">{st.description}</p>
                      </div>
                      {open && (
                        <div className="hidden gap-0.5 sm:flex" aria-label={`${stars} yulduz`}>
                          {[1, 2, 3].map(i => <Star key={i} className={`h-4 w-4 ${i <= stars ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />)}
                        </div>
                      )}
                      <button disabled={!open} onClick={() => startStage(st.level)} aria-label={`${st.name}: o'ynash`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer sm:h-auto sm:w-auto sm:px-4 sm:py-2.5">
                        <Play className="h-4 w-4 fill-current sm:h-3.5 sm:w-3.5" aria-hidden="true" /> <span className="hidden sm:inline">O'ynash</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </motion.section>
          )}

          {/* ─── O'yin ─── */}
          {phase === 'playing' && (
            <motion.section key="play" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="flex w-full flex-col items-center gap-4 lg:flex-row lg:items-start lg:justify-center lg:gap-8">

              {/* Taxta */}
              <div className="w-full max-w-[min(92vw,560px)]">
                <div className="rounded-[22px] bg-gradient-to-br from-[#5b3a21] via-[#3f2715] to-[#2a190d] p-[3.2%] shadow-[0_30px_60px_-25px_rgba(42,25,13,0.7),inset_0_1px_0_rgba(255,255,255,0.12)]">
                  <div className="relative aspect-square overflow-hidden rounded-[10px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)]">
                    {/* Kataklar */}
                    <div className="absolute inset-0 grid grid-cols-8 grid-rows-8">
                      {Array.from({ length: SIZE * SIZE }, (_, i) => {
                        const r = Math.floor(i / SIZE);
                        const c = i % SIZE;
                        const dark = (r + c) % 2 === 1;
                        const k = `${r},${c}`;
                        const isLast = lastMove && (same(lastMove.from, { r, c }) || same(lastMove.path[lastMove.path.length - 1], { r, c }));
                        const isHint = hint && (same(hint.from, { r, c }) || hint.path.some(p => same(p, { r, c })));
                        const target = targets.get(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => onSquare(r, c)}
                            aria-label={`${sq({ r, c })}${display[r][c] ? (display[r][c]!.side === 'w' ? ', oq dona' : ', qora dona') : ''}`}
                            className={`relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 ${dark
                              ? 'bg-[linear-gradient(135deg,#a8744b,#8c5a35)] cursor-pointer'
                              : 'bg-[linear-gradient(135deg,#f3e2c2,#e8d1a8)] cursor-default'}`}
                          >
                            {isLast && <span className="absolute inset-0 bg-amber-300/35" />}
                            {isHint && <span className="absolute inset-[6%] rounded-md ring-2 ring-sky-400/90" />}
                            {target === false && <span className="absolute left-1/2 top-1/2 h-[26%] w-[26%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2a190d]/35" />}
                            {target === true && <span className="absolute inset-[10%] rounded-full ring-[3px] ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.6)]" />}
                            {/* Koordinatalar */}
                            {c === 0 && <span className={`absolute left-[4%] top-[3%] text-xs font-semibold sm:text-xs ${dark ? 'text-[#f3e2c2]/80' : 'text-[#8c5a35]/80'}`}>{SIZE - r}</span>}
                            {r === SIZE - 1 && <span className={`absolute bottom-[2%] right-[6%] text-xs font-semibold sm:text-xs ${dark ? 'text-[#f3e2c2]/80' : 'text-[#8c5a35]/80'}`}>{FILES[c]}</span>}
                          </button>
                        );
                      })}
                    </div>

                    {/* Donalar — alohida qatlam: joy almashganda silliq siljiydi */}
                    <div className="pointer-events-none absolute inset-0">
                      <AnimatePresence>
                        {pieces.map(({ piece, r, c }) => {
                          const k = `${r},${c}`;
                          const isSelected = selection && same(selection.step ? selection.candidates[0].path[selection.step - 1] : selection.origin, { r, c });
                          const canMove = turn === 'w' && !selection?.step && movablePieces.has(k);
                          const ghost = ghosts.has(k);
                          return (
                            <motion.div
                              key={piece.id}
                              initial={false}
                              animate={{ left: pct(c), top: pct(r), opacity: ghost ? 0.35 : 1, scale: isSelected ? 1.06 : 1 }}
                              exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.25 } }}
                              transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }}
                              className="absolute flex h-[12.5%] w-[12.5%] items-center justify-center"
                            >
                              <div className={`relative h-[78%] w-[78%] rounded-full ${piece.side === 'w'
                                ? 'bg-[radial-gradient(circle_at_35%_28%,#ffffff,#f4ecdc_55%,#d8c6a0)] shadow-[0_3px_0_#b59a6b,0_6px_10px_rgba(0,0,0,0.35)]'
                                : 'bg-[radial-gradient(circle_at_35%_28%,#62626b,#2a2a30_55%,#111114)] shadow-[0_3px_0_#050506,0_6px_10px_rgba(0,0,0,0.45)]'}
                                ${isSelected ? 'ring-[3px] ring-sky-400' : mustCapture && canMove ? 'ring-[3px] ring-emerald-400 animate-pulse' : ''}`}
                              >
                                {/* Ariq (concentric groove) */}
                                <span className={`absolute inset-[18%] rounded-full ${piece.side === 'w' ? 'border border-[#c9b48a]/70' : 'border border-white/10'}`} />
                                {piece.king && (
                                  <span className="absolute inset-0 flex items-center justify-center">
                                    <Crown className={`h-[48%] w-[48%] ${piece.side === 'w' ? 'fill-amber-400 text-amber-600' : 'fill-amber-300 text-amber-200'} drop-shadow`} strokeWidth={1.75} />
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>

              {/* Yon panel */}
              <aside className="w-full max-w-[min(92vw,560px)] space-y-3 lg:w-72">
                <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-700"><Bot className="h-4 w-4 text-slate-500" /> Raqib</span>
                    <span className="tabular-nums font-semibold">{counts.b} dona{counts.bKings ? ` · ${counts.bKings} dama` : ''}</span>
                  </div>
                  <div className="my-3 h-px bg-slate-100" />
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-700"><User className="h-4 w-4 text-slate-500" /> {playerName.trim() || 'Siz'}</span>
                    <span className="tabular-nums font-semibold">{counts.w} dona{counts.wKings ? ` · ${counts.wKings} dama` : ''}</span>
                  </div>
                </div>

                <div className={`flex items-center gap-2.5 rounded-2xl border p-4 text-sm font-medium shadow-sm ${thinking ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`} role="status" aria-live="polite">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${thinking ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'}`} />
                  {thinking ? "Raqib o'ylamoqda…" : message}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button onClick={askHint} disabled={!hintsLeft || thinking}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 cursor-pointer">
                    <Lightbulb className="h-4 w-4 text-sky-500" /> Maslahat ({hintsLeft})
                  </button>
                  <button onClick={() => startStage(level)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer">
                    <RotateCcw className="h-4 w-4" /> Qaytadan
                  </button>
                </div>
                <p className="px-1 text-xs text-slate-500">{STAGES[level - 1]?.name} bosqichi · {STAGES[level - 1]?.description}</p>
              </aside>
            </motion.section>
          )}

          {/* ─── Natija ─── */}
          {(phase === 'victory' || phase === 'defeat' || phase === 'draw') && (
            <motion.section key="result" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-8 text-center shadow-[0_24px_60px_-30px_rgba(15,23,42,0.4)] backdrop-blur-xl">
              <GameIcon
                icon={phase === 'victory' ? Trophy : phase === 'defeat' ? HeartCrack : Handshake}
                gradient={phase === 'victory' ? 'from-amber-400 via-orange-500 to-rose-500' : phase === 'defeat' ? 'from-slate-400 to-slate-600' : 'from-sky-400 to-indigo-500'}
                size="xl" className="mx-auto mb-4"
              />
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                {phase === 'victory' ? "G'alaba!" : phase === 'defeat' ? 'Bu safar raqib yutdi' : 'Durang'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                {phase === 'victory' ? `${STAGES[level - 1]?.name} bosqichi zabt etildi. ${counts.w} ta donangiz saqlandi.`
                  : phase === 'defeat' ? "Yurishlarni oldindan o'ylang va maslahatdan foydalaning."
                  : "Uzoq vaqt urishsiz faqat damalar yurdi — durang."}
              </p>
              {phase === 'victory' && (
                <div className="my-5 flex justify-center gap-1.5" aria-label={`${earnedStars} yulduz`}>
                  {[1, 2, 3].map(i => (
                    <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 * i, type: 'spring' }}>
                      <Star className={`h-9 w-9 ${i <= earnedStars ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />
                    </motion.span>
                  ))}
                </div>
              )}
              <div className="mt-6 flex flex-col gap-2">
                {phase === 'victory' && level < STAGES.length ? (
                  <button onClick={() => startStage(level + 1)} className="flex items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white hover:bg-black cursor-pointer">
                    <Swords className="h-4 w-4" /> Keyingi bosqich
                  </button>
                ) : (
                  <button onClick={() => startStage(level)} className="flex items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white hover:bg-black cursor-pointer">
                    <RotateCcw className="h-4 w-4" /> Yana o'ynash
                  </button>
                )}
                <button onClick={() => setPhase('stage_select')} className="rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  Bosqichlar
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

export { Shashka };
