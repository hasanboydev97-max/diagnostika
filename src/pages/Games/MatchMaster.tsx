import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Sparkles, Check } from 'lucide-react';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import { finishStage, starsFromScore, STAGES } from '../../lib/journey';
import { PAPER, StartPanel, InfoRow, QuizTop, ResultPanel, TopScores } from '../../components/games/kit/GameKit';
import { gameSound } from '../../utils/gameSound';
import { MATCH_DATABASE, type MatchPair } from '../../data/games/matchMaster';
import { useGameContent } from '../../hooks/useGameContent';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'match-master';
const GAME_DURATION = 90;



interface Card {
  id: string;
  pairId: string;
  text: string;
  category: string;
  isFlipped: boolean;
  isMatched: boolean;
}

interface GameRecord {
  _id: string;
  playerName: string;
  score: number;
  createdAt: string;
}

const MatchMaster = () => {
  // Kontent serverdan olinadi (o'qituvchi yangi so'z/savol qo'shsa deploy'siz chiqadi); server ishlamasa — o'rnatilgan ro'yxat
  const { items: contentItems } = useGameContent<MatchPair>('match-master', MATCH_DATABASE, { limit: 100 }, (it: any) => ({ pairId: it.id, itemA: it.itemA, itemB: it.itemB, category: it.category }));
  const bankRef = useRef(contentItems);
  bankRef.current = contentItems;
  const navigate = useNavigate();
  const [gameState, setGameState] = useState<'start' | 'playing' | 'gameover'>('start');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [combo, setCombo] = useState(0);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [leaderboard, setLeaderboard] = useState<GameRecord[]>([]);

  const [cards, setCards] = useState<Card[]>([]);
  const [, setFlippedCards] = useState<Card[]>([]);
  const [, setMatchedPairsCount] = useState(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Ochiq kartalar (sinxron nusxa): tez bosishda uchinchi karta ochilib qolmasin
  const flippedRef = useRef<Card[]>([]);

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

  const setupGrid = useCallback(() => {
    // Pick 6 random pairs (12 cards total for crisp 4x3 grid)
    const shuffledPairs = [...bankRef.current].sort(() => Math.random() - 0.5).slice(0, 6);

    const generatedCards: Card[] = [];
    shuffledPairs.forEach(pair => {
      generatedCards.push({
        id: `${pair.pairId}-A-${Math.random()}`,
        pairId: pair.pairId,
        text: pair.itemA,
        category: pair.category,
        isFlipped: false,
        isMatched: false
      });
      generatedCards.push({
        id: `${pair.pairId}-B-${Math.random()}`,
        pairId: pair.pairId,
        text: pair.itemB,
        category: pair.category,
        isFlipped: false,
        isMatched: false
      });
    });

    setCards(generatedCards.sort(() => Math.random() - 0.5));
    setFlippedCards([]); flippedRef.current = [];
    setMatchedPairsCount(0);
  }, []);

  const scoreRef = useRef(score); scoreRef.current = score;
  const nameRef = useRef(playerName); nameRef.current = playerName;

  const endGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setGameState('gameover');
    gameSound.playVictory();
    finishStage('match-master', starsFromScore('match-master', scoreRef.current));
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    if (nameRef.current) saveScore(scoreRef.current, nameRef.current);
  }, []);

  const startGame = () => {
    if (!playerName.trim()) {
      toast.error('Iltimos, ismingizni kiriting!');
      return;
    }
    setScore(0);
    setCombo(0);
    setTimeLeft(GAME_DURATION);
    setGameState('playing');
    setupGrid();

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

  const handleCardClick = (card: Card) => {
    if (card.isFlipped || card.isMatched || flippedRef.current.length >= 2 || flippedRef.current.some(c => c.id === card.id)) return;

    gameSound.playFlip();

    // Flip card
    setCards(prev => prev.map(c => c.id === card.id ? { ...c, isFlipped: true } : c));
    const newFlipped = [...flippedRef.current, card];
    flippedRef.current = newFlipped;
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [first, second] = newFlipped;
      recordGameAnswer({ gameId: 'match-master', isCorrect: first.pairId === second.pairId, ...answerMeta({ id: first.pairId }, 'Umumiy bilim', (first as any).category || '') });

      if (first.pairId === second.pairId) {
        // MATCH!
        gameSound.playCorrect();
        const roundScore = 40 + combo * 10;
        setScore(prev => prev + roundScore);
        setCombo(prev => prev + 1);

        setCards(prev => prev.map(c => c.pairId === first.pairId ? { ...c, isMatched: true } : c));
        setFlippedCards([]); flippedRef.current = [];
        setMatchedPairsCount(prev => {
          const next = prev + 1;
          if (next >= 6) {
            // Level Cleared! Re-shuffle new grid
            toast.success('Barcha juftliklar topildi! Yangi doska ochildi 🔥', { duration: 2000 });
            setTimeout(() => {
              setupGrid();
            }, 1000);
          }
          return next;
        });
      } else {
        // NO MATCH
        gameSound.playWrong();
        setCombo(0);
        setTimeout(() => {
          setCards(prev => prev.map(c => (c.id === first.id || c.id === second.id) ? { ...c, isFlipped: false } : c));
          setFlippedCards([]); flippedRef.current = [];
        }, 900);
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
      <GameHeader gameId="match-master" muted={muted} onToggleMute={toggleSound}>
        {gameState === 'playing' && (
          <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" />}>{score} ball</HeaderStat>
        )}
      </GameHeader>

      {/* Main Content */}
      <main className="flex flex-col items-center justify-center flex-1 w-full max-w-4xl mx-auto p-4 md:p-6 relative z-10">
        <AnimatePresence mode="wait">
          {gameState === 'start' && (
            <StartPanel key="start" gameId="match-master" intro="Kartalarni ochib, bir-biriga mos atama, formula va tarjima juftliklarini toping. 90 soniya ichida iloji boricha ko'p juftlik." name={playerName} onName={setPlayerName} onStart={startGame}>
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
              <QuizTop gameId="match-master" index={0} label={combo >= 2 ? `${combo} ta ketma-ket to'g'ri` : `${score} ball`} timeLeft={timeLeft} timeMax={GAME_DURATION} />

              {/* Memory Cards Grid (4 Columns x 3 Rows) */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4 w-full">
                {cards.map(card => (
                  <motion.div
                    key={card.id}
                    whileHover={{ scale: card.isMatched ? 1 : 1.03 }}
                    whileTap={{ scale: card.isMatched ? 1 : 0.97 }}
                    onClick={() => handleCardClick(card)}
                    role="button"
                    tabIndex={card.isMatched ? -1 : 0}
                    aria-label={card.isFlipped || card.isMatched ? card.text : 'Yopiq karta'}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleCardClick(card); } }}
                    className={`h-28 sm:h-32 rounded-2xl cursor-pointer select-none transition-all duration-300 flex items-center justify-center p-3 text-center border relative overflow-hidden shadow-xs ${
                      card.isMatched 
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 opacity-95 pointer-events-none' 
                        : card.isFlipped 
                          ? 'bg-indigo-600 text-white font-bold text-base md:text-lg border-indigo-600 shadow-sm shadow-indigo-600/30' 
                          : 'bg-white hover:bg-zinc-50 border-zinc-200/80 hover:border-indigo-300 text-zinc-700'
                    }`}
                  >
                    {card.isFlipped || card.isMatched ? (
                      <span className="font-bold text-sm md:text-base leading-tight relative z-10 flex flex-col items-center gap-1.5">
                        {card.isMatched && <Check className="w-5 h-5 text-emerald-600" />}
                        {card.text}
                      </span>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Sparkles className="w-7 h-7 text-indigo-400 opacity-40" />
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {gameState === 'gameover' && (
            <div key="gameover" className="flex w-full flex-col items-center">
              <ResultPanel
                gameId="match-master"
                passed={starsFromScore('match-master', score) > 0}
                stars={starsFromScore('match-master', score)}
                title={'Vaqt tugadi'}
                text={starsFromScore('match-master', score) > 0 ? 'Natijangiz saqlandi.' : `Bosqichni o'tish uchun kamida ${STAGES.find(x => x.gameId === 'match-master')?.scoreStars?.[0]} ball kerak.`}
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

export default MatchMaster;
