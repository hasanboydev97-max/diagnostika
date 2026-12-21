import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { finishStage, starsFromScore, STAGES } from '../../lib/journey';
import { PAPER, StartPanel, InfoRow, QuizTop, ResultPanel, TopScores } from '../../components/games/kit/GameKit';
import { gameSound } from '../../utils/gameSound';
import { BLAST_ROUNDS, type GameRound } from '../../data/games/wordBlast';
import { useGameContent } from '../../hooks/useGameContent';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'word-blast';
const GAME_DURATION = 60;

interface BlastWord {
  id: string;
  term: string;
  categoryIndex: number; // Index in categories array
}



interface GameRecord {
  _id: string;
  playerName: string;
  score: number;
  createdAt: string;
}

const WordBlast = () => {
  // Kontent serverdan olinadi (o'qituvchi yangi so'z/savol qo'shsa deploy'siz chiqadi); server ishlamasa — o'rnatilgan ro'yxat
  const { items: contentItems } = useGameContent<GameRound>('word-blast', BLAST_ROUNDS, { limit: 50 });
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

  const [currentRound, setCurrentRound] = useState<GameRound>(BLAST_ROUNDS[0]);
  const [activeWord, setActiveWord] = useState<BlastWord | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Har bir so'z faqat bir marta "otiladi"
  const answeredId = useRef('');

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

  const spawnNextWord = useCallback((round?: GameRound) => {
    const rnd = round || bankRef.current[Math.floor(Math.random() * bankRef.current.length)];
    setCurrentRound(rnd);
    const item = rnd.words[Math.floor(Math.random() * rnd.words.length)];
    setActiveWord({
      id: `w-${Math.random()}`,
      term: item.term,
      categoryIndex: item.categoryIndex
    });
  }, []);

  const scoreRef = useRef(score); scoreRef.current = score;
  const nameRef = useRef(playerName); nameRef.current = playerName;

  const endGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setGameState('gameover');
    gameSound.playVictory();
    finishStage('word-blast', starsFromScore('word-blast', scoreRef.current));
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
    if (nameRef.current) saveScore(scoreRef.current, nameRef.current);
  }, []);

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
    spawnNextWord();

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

  const handleCategoryChoice = (catIdx: number) => {
    if (!activeWord || answeredId.current === activeWord.id) return;
    answeredId.current = activeWord.id;
    recordGameAnswer({ gameId: 'word-blast', isCorrect: catIdx === activeWord.categoryIndex, ...answerMeta(currentRound, 'Umumiy bilim', currentRound.title) });

    if (catIdx === activeWord.categoryIndex) {
      // Correct Shoot!
      const comboBonus = combo * 10;
      const roundScore = 30 + comboBonus;
      setScore(prev => prev + roundScore);
      const newCombo = combo + 1;
      setCombo(newCombo);

      if (newCombo >= 3) {
        gameSound.playCombo(newCombo);
      } else {
        gameSound.playCorrect();
      }

      spawnNextWord(currentRound);
    } else {
      // Wrong Shoot! — to'g'ri toifani ko'rsatamiz (o'quvchi xatosidan o'rgansin)
      gameSound.playWrong();
      const rightCat = currentRound.categories[activeWord.categoryIndex];
      if (rightCat) toast.error(`${activeWord.term} — ${rightCat}`, { duration: 1600 });
      setCombo(0);
      const newLives = lives - 1;
      setLives(newLives);

      if (newLives <= 0) {
        endGame();
      } else {
        spawnNextWord(currentRound);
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
      <GameHeader gameId="word-blast" muted={muted} onToggleMute={toggleSound}>
        {gameState === 'playing' && (
          <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" />}>{score} ball</HeaderStat>
        )}
      </GameHeader>

      {/* Main Area */}
      <main className="flex flex-col items-center justify-center flex-1 w-full max-w-4xl mx-auto p-4 md:p-6 relative z-10">
        <AnimatePresence mode="wait">
          {gameState === 'start' && (
            <StartPanel key="start" gameId="word-blast" intro="Ekranda chiqqan atamani to'g'ri guruhga yuboring. 60 soniya va 3 ta jon, tez va aniq javob ko'proq ball beradi." name={playerName} onName={setPlayerName} onStart={startGame}>
              {leaderboard.length > 0 && <InfoRow icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>Eng yaxshi natija: <b className="tabular-nums">{Math.max(...leaderboard.map(r => r.score))} ball</b></InfoRow>}
            </StartPanel>
          )}

          {/* PLAYING */}
          {gameState === 'playing' && (
            <motion.div key="playing"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="w-full flex flex-col items-center max-w-3xl space-y-6"
            >
              <QuizTop gameId="word-blast" index={0} label={combo >= 2 ? `${combo} ta ketma-ket to'g'ri` : `${score} ball`} lives={lives} timeLeft={timeLeft} timeMax={GAME_DURATION} />

              {/* Target Word Display Card */}
              <div className="w-full bg-white rounded-3xl border border-zinc-200/80 shadow-xs p-8 md:p-12 text-center relative min-h-[220px] flex flex-col items-center justify-center overflow-hidden">
                <div className="absolute top-0 inset-x-0 h-1 bg-zinc-100">
                  <motion.div
                    className={`h-full ${timeLeft > 15 ? 'bg-indigo-600' : 'bg-rose-500'}`}
                    initial={{ width: '100%' }}
                    animate={{ width: `${(timeLeft / GAME_DURATION) * 100}%` }}
                    transition={{ duration: 1, ease: 'linear' }}
                  />
                </div>
                <span className="text-xs uppercase font-bold tracking-wider text-indigo-700 bg-indigo-50 px-3.5 py-1 rounded-full border border-indigo-100 mb-6 inline-block">
                  {currentRound.title}
                </span>
                <motion.div
                  key={activeWord?.id}
                  initial={{ scale: 0.8, opacity: 0, y: 10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  className="font-sans font-extrabold text-3xl md:text-5xl text-zinc-900 tracking-tight"
                >
                  {activeWord?.term}
                </motion.div>
              </div>

              {/* Category Choice Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 w-full">
                {currentRound.categories.map((cat, idx) => (
                  <motion.button
                    key={idx}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleCategoryChoice(idx)}
                    className="py-5 px-5 rounded-2xl bg-white border border-zinc-200/80 hover:border-indigo-500 hover:bg-indigo-600 hover:text-white text-zinc-800 font-bold text-sm md:text-base tracking-wide shadow-xs transition-all text-center flex items-center justify-center min-h-[90px] cursor-pointer"
                  >
                    {cat}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {gameState === 'gameover' && (
            <div key="gameover" className="flex w-full flex-col items-center">
              <ResultPanel
                gameId="word-blast"
                passed={starsFromScore('word-blast', score) > 0}
                stars={starsFromScore('word-blast', score)}
                title={lives <= 0 ? 'Jonlar tugadi' : 'Vaqt tugadi'}
                text={starsFromScore('word-blast', score) > 0 ? 'Natijangiz saqlandi.' : `Bosqichni o'tish uchun kamida ${STAGES.find(x => x.gameId === 'word-blast')?.scoreStars?.[0]} ball kerak.`}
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

export default WordBlast;
