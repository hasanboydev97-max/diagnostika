import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, RotateCcw, Check } from 'lucide-react';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { finishStage, starsFromScore, STAGES } from '../../lib/journey';
import { PAPER, StartPanel, InfoRow, QuizTop, ResultPanel, TopScores } from '../../components/games/kit/GameKit';
import { gameSound } from '../../utils/gameSound';
import { FORMULA_DATABASE, type FormulaItem } from '../../data/games/formulaChain';
import { useGameContent } from '../../hooks/useGameContent';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import { isEquivalentFormula } from '../../games/formula/equivalence';
import { pickFresh } from '../../games/common/pickFresh';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'formula-chain';
const GAME_DURATION = 75;



interface GameRecord {
  _id: string;
  playerName: string;
  score: number;
  createdAt: string;
}

const FormulaChain = () => {
  // Kontent serverdan olinadi (o'qituvchi yangi so'z/savol qo'shsa deploy'siz chiqadi); server ishlamasa — o'rnatilgan ro'yxat
  const { items: contentItems } = useGameContent<FormulaItem>('formula-chain', FORMULA_DATABASE, { limit: 100 });
  const bankRef = useRef(contentItems);
  bankRef.current = contentItems;
  const navigate = useNavigate();
  const [gameState, setGameState] = useState<'start' | 'playing' | 'gameover'>('start');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [leaderboard, setLeaderboard] = useState<GameRecord[]>([]);

  // Round State
  const [currentFormula, setCurrentFormula] = useState<FormulaItem>(FORMULA_DATABASE[0]);
  const [availableBlocks, setAvailableBlocks] = useState<{ id: string; val: string }[]>([]);
  const [selectedBlocks, setSelectedBlocks] = useState<{ id: string; val: string }[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Tekshirilayotgan javobni qayta yuborib bo'lmasin
  const checkLock = useRef(false);
  const recentRef = useRef<FormulaItem[]>([]);

  // Fetch Leaderboard
  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/games/leaderboard/${GAME_ID}`);
      if (res.ok) setLeaderboard(await res.json());
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const saveScore = async (finalScore: number, name: string) => {
    if (finalScore <= 0 || !name.trim()) return;
    try {
      await fetch(`${API_URL}/games/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: name.trim().toUpperCase(),
          gameId: GAME_ID,
          score: finalScore,
        }),
      });
      fetchLeaderboard();
    } catch (e) {
      console.error('Score save error:', e);
    }
  };

  // Setup Next Round
  const setupRound = useCallback((pool?: FormulaItem[]) => {
    const list = pool || bankRef.current;
    const formula = pickFresh(list, recentRef.current);
    setCurrentFormula(formula);
    checkLock.current = false;

    // Shuffle blocks with unique tracking IDs
    const blocksWithIds = formula.blocks.map((b, i) => ({ id: `${b}-${i}-${Math.random()}`, val: b }));
    // Aralashtirilgan bloklar tayyor javob tartibida qolmasin
    let shuffled = [...blocksWithIds];
    for (let t = 0; t < 6 && shuffled.map(b => b.val).join('') === formula.blocks.join(''); t++) {
      shuffled = [...blocksWithIds].sort(() => Math.random() - 0.5);
    }

    setAvailableBlocks(shuffled);
    setSelectedBlocks([]);
    setFeedback(null);
  }, []);

  // End Game
  const endGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setGameState('gameover');
    gameSound.playVictory();
    finishStage('formula-chain', starsFromScore('formula-chain', scoreRef.current));
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
    if (nameRef.current) {
      saveScore(scoreRef.current, nameRef.current);
    }
  }, []);

  const scoreRef = useRef(score);
  scoreRef.current = score;
  const livesRef = useRef(lives);
  livesRef.current = lives;
  const nameRef = useRef(playerName);
  nameRef.current = playerName;

  // Start Game
  const startGame = () => {
    if (!playerName.trim()) {
      toast.error('Iltimos, ismingizni kiriting!');
      return;
    }
    setScore(0);
    setLives(3);
    setCombo(0);
    setTimeLeft(GAME_DURATION);
    setGameState('playing');
    setupRound();

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          endGame();
          return 0;
        }
        if (prev <= 10) gameSound.playTick(prev <= 4);
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Handle Block Tap
  const handleSelectBlock = (item: { id: string; val: string }) => {
    if (checkLock.current) return;
    gameSound.playFlip();
    setAvailableBlocks(prev => prev.filter(b => b.id !== item.id));
    setSelectedBlocks(prev => [...prev, item]);
  };

  const handleDeselectBlock = (item: { id: string; val: string }) => {
    if (checkLock.current) return;
    gameSound.playFlip();
    setSelectedBlocks(prev => prev.filter(b => b.id !== item.id));
    setAvailableBlocks(prev => [...prev, item]);
  };

  // Check Solution
  const checkSolution = () => {
    if (checkLock.current) return;
    checkLock.current = true;
    // Matematik jihatdan teng javob ham to'g'ri (F = a · m, c² = b² + a² ...); kimyoda tomonlar o'rni saqlanadi
    const isCorrect = isEquivalentFormula(selectedBlocks.map(b => b.val), currentFormula.blocks, { allowSwap: currentFormula.category !== 'Kimyo' });
    recordGameAnswer({ gameId: 'formula-chain', isCorrect, ...answerMeta(currentFormula, currentFormula.category, currentFormula.title) });

    if (isCorrect) {
      // Correct!
      setFeedback('correct');
      const comboBonus = combo * 10;
      const roundScore = 50 + comboBonus;
      const newScore = score + roundScore;
      setScore(newScore);
      const newCombo = combo + 1;
      setCombo(newCombo);

      if (newCombo >= 3) {
        gameSound.playCombo(newCombo);
      } else {
        gameSound.playCorrect();
      }

      toast.success(`Barakalla! +${roundScore} ball`, { duration: 1500 });

      setTimeout(() => {
        setupRound();
      }, 1000);
    } else {
      // Wrong!
      setFeedback('wrong');
      gameSound.playWrong();
      setCombo(0);
      const newLives = lives - 1;
      setLives(newLives);

      toast.error('Ketma-ketlik noto\'g\'ri! Qaytadan urinib ko\'ring.', { duration: 1500 });

      if (newLives <= 0) {
        setTimeout(() => endGame(), 1000);
      } else {
        setTimeout(() => {
          // Reset current round selection
          const blocksWithIds = currentFormula.blocks.map((b, i) => ({ id: `${b}-${i}-${Math.random()}`, val: b }));
          setAvailableBlocks([...blocksWithIds].sort(() => Math.random() - 0.5));
          setSelectedBlocks([]);
          setFeedback(null);
          checkLock.current = false;
        }, 1200);
      }
    }
  };

  const toggleSound = () => {
    const isMuted = gameSound.toggleMute();
    setMuted(isMuted);
  };

  return (
    <div className="min-h-screen font-sans flex flex-col text-graphite" style={PAPER}>
      {/* Header */}
      <GameHeader gameId="formula-chain" muted={muted} onToggleMute={toggleSound}>
        {gameState === 'playing' && (
          <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" />}>{score} ball</HeaderStat>
        )}
      </GameHeader>

      {/* Main Body */}
      <main className="flex flex-col items-center justify-center flex-1 w-full max-w-4xl mx-auto p-4 md:p-6 relative z-10">
        <AnimatePresence mode="wait">
          {gameState === 'start' && (
            <StartPanel key="start" gameId="formula-chain" intro="Formulani bloklardan to'g'ri tartibda yig'ing. 75 soniya va 3 ta jon, ketma-ket to'g'ri javoblar qo'shimcha ball beradi." name={playerName} onName={setPlayerName} onStart={startGame}>
              {leaderboard.length > 0 && <InfoRow icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>Eng yaxshi natija: <b className="tabular-nums">{Math.max(...leaderboard.map(r => r.score))} ball</b></InfoRow>}
            </StartPanel>
          )}

          {/* 2. PLAYING SCREEN */}
          {gameState === 'playing' && (
            <motion.div key="playing-screen"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="w-full flex flex-col items-center max-w-3xl space-y-6"
            >
              <QuizTop gameId="formula-chain" index={0} label={combo >= 2 ? `${combo} ta ketma-ket to'g'ri` : `${score} ball`} lives={lives} timeLeft={timeLeft} timeMax={GAME_DURATION} />

              {/* Task / Formula Hint Box */}
              <div className="w-full bg-white rounded-2xl border border-zinc-200/80 p-6 md:p-8 text-center shadow-xs relative overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-1 bg-zinc-100">
                  <motion.div
                    className="h-full bg-indigo-600"
                    initial={{ width: '100%' }}
                    animate={{ width: `${(timeLeft / GAME_DURATION) * 100}%` }}
                    transition={{ duration: 1, ease: 'linear' }}
                  />
                </div>
                
                <span className="px-3 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 text-xs font-bold uppercase tracking-wider mb-3 inline-block mt-1">
                  {currentFormula.category}
                </span>

                <h2 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 mb-2">
                  {currentFormula.title}
                </h2>
                <p className="text-zinc-500 text-xs font-medium">
                  "{currentFormula.hint}"
                </p>
              </div>

              {/* Selected Formula Chain Dropzone */}
              <div className={`w-full min-h-[110px] p-5 rounded-2xl border-2 transition-all flex flex-wrap items-center justify-center gap-2.5 relative shadow-xs
                ${feedback === 'correct' ? 'bg-emerald-50 border-emerald-500' : feedback === 'wrong' ? 'bg-rose-50 border-rose-500' : 'bg-indigo-50/30 border-dashed border-indigo-200'}`}>
                {selectedBlocks.length === 0 ? (
                  <span className="text-zinc-500 text-xs font-medium uppercase tracking-wider">
                    Pastdagi bloklarni bosib zanjirni shakllantiring...
                  </span>
                ) : (
                  selectedBlocks.map(item => (
                    <motion.button
                      key={item.id}
                      layout
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.8, opacity: 0 }}
                      onClick={() => handleDeselectBlock(item)}
                      className="px-5 py-3 rounded-xl bg-indigo-600 text-white font-bold text-base md:text-lg shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center justify-center min-w-[54px] cursor-pointer"
                    >
                      <span className="whitespace-nowrap">{item.val}</span>
                    </motion.button>
                  ))
                )}
              </div>

              {/* Available Blocks Pool */}
              <div className="w-full bg-white rounded-2xl border border-zinc-200/80 p-5 md:p-6 shadow-xs">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-4 text-center">
                  Mavjud Bloklar
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 md:gap-3 min-h-[70px]">
                  {availableBlocks.map(item => (
                    <motion.button
                      key={item.id}
                      layout
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.9, opacity: 0 }}
                      onClick={() => handleSelectBlock(item)}
                      className="px-5 py-3 rounded-xl bg-white text-zinc-900 font-bold text-base md:text-lg border border-zinc-200/80 hover:border-indigo-400 hover:bg-indigo-50/50 transition-all shadow-xs flex items-center justify-center min-w-[54px] cursor-pointer hover:scale-105 active:scale-95"
                    >
                      <span className="whitespace-nowrap">{item.val}</span>
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Check Action Button */}
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setupRound()}
                  className="w-12 h-auto py-3.5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-600 font-bold text-xs uppercase tracking-wider border border-zinc-200/80 transition-colors flex items-center justify-center shadow-xs"
                  title="O'tkazib yuborish"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  disabled={selectedBlocks.length === 0}
                  onClick={checkSolution}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm shadow-indigo-600/20 disabled:opacity-50"
                >
                  <Check className="w-5 h-5" /> Tekshirish
                </button>
              </div>
            </motion.div>
          )}

          {gameState === 'gameover' && (
            <div key="gameover" className="flex w-full flex-col items-center">
              <ResultPanel
                gameId="formula-chain"
                passed={starsFromScore('formula-chain', score) > 0}
                stars={starsFromScore('formula-chain', score)}
                title={lives <= 0 ? 'Jonlar tugadi' : 'Vaqt tugadi'}
                text={starsFromScore('formula-chain', score) > 0 ? 'Natijangiz saqlandi.' : `Bosqichni o'tish uchun kamida ${STAGES.find(x => x.gameId === 'formula-chain')?.scoreStars?.[0]} ball kerak.`}
                score={score}
                primary={{ label: "Qayta o'ynash", onClick: startGame }}
                secondary={{ label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
              />
              <TopScores rows={leaderboard} me={playerName} />
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default FormulaChain;
