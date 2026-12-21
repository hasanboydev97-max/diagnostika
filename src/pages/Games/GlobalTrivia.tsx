import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { GameScreen, StartPanel, LevelList, QuizTop, PromptCard, AnswerOptions, FeedbackBar, ResultPanel, Loading } from '../../components/games/kit/GameKit';
import confetti from 'canvas-confetti';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { fetchOpenTriviaQuestions, type TriviaQuestion } from '../../services/openTriviaService';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import { HeaderStat } from '../../components/games/ui/GameHeader';

/** Vaqt tugaganini bildiruvchi belgi (hech qachon to'g'ri javob bo'la olmaydi) */
const TIME_UP = '\u0000time-up';

interface TriviaStage {
  level: number;
  name: string;
  categoryKey: string;
  difficulty: 'easy' | 'medium' | 'hard';
  targetQuestions: number;
}

const TRIVIA_STAGES: TriviaStage[] = [
  { level: 1, name: 'Tabiat va fan', categoryKey: 'science', difficulty: 'easy', targetQuestions: 5 },
  { level: 2, name: 'IT va kompyuter', categoryKey: 'computers', difficulty: 'easy', targetQuestions: 5 },
  { level: 3, name: 'Geografiya', categoryKey: 'geography', difficulty: 'medium', targetQuestions: 5 },
  { level: 4, name: 'Dunyo tarixi', categoryKey: 'history', difficulty: 'medium', targetQuestions: 5 },
  { level: 5, name: 'Umumiy bilim ustasi', categoryKey: 'general', difficulty: 'hard', targetQuestions: 5 },
];

export const GlobalTrivia = () => {
  const navigate = useNavigate();
  const [gameState, setGameState] = useState<'stage_select' | 'loading' | 'playing' | 'stage_victory' | 'gameover'>('stage_select');
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [currentStageLevel, setCurrentStageLevel] = useState<number>(1);
  const [unlockedStageLevel, setUnlockedStageLevel] = useState<number>(1);
  const [stageStars, setStageStars] = useState<Record<number, number>>({});

  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [clickedOption, setClickedOption] = useState<string | null>(null);
  const [mascotQuote, setMascotQuote] = useState("Dunyo bilimlarini egallashga tayyormisan? 🌍");
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('hb_global_trivia_stages');
      if (saved) {
        const parsed = JSON.parse(saved);
        setUnlockedStageLevel(parsed.unlockedStageLevel || 1);
        setStageStars(parsed.stageStars || {});
      }
    } catch (_) {}
  }, []);

  const syncScore = (v: number) => { scoreRef.current = v; setScore(v); };
  const syncLives = (v: number) => { livesRef.current = v; setLives(v); };

  const toggleSound = () => {
    setIsMuted(gameSound.toggleMute());
  };

  const completeVictory = useCallback((stageLvl: number, finalScore: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    syncScore(finalScore);
    const earnedStars = Math.max(1, livesRef.current);
    const nextUnlocked = Math.max(unlockedStageLevel, Math.min(5, stageLvl + 1));
    const newStageStars = { ...stageStars, [stageLvl]: Math.max(stageStars[stageLvl] || 0, earnedStars) };

    setUnlockedStageLevel(nextUnlocked);
    setStageStars(newStageStars);

    try {
      localStorage.setItem('hb_global_trivia_stages', JSON.stringify({
        unlockedStageLevel: nextUnlocked,
        stageStars: newStageStars
      }));
    } catch (_) {}

    gameSound.playVictory();
    finishStage('global-trivia', earnedStars);
    confetti({ particleCount: 130, spread: 90, origin: { y: 0.5 } });
    setGameState('stage_victory');
  }, [unlockedStageLevel, stageStars]);

  const endGameover = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    gameSound.playGameOver();
    finishStage('global-trivia', 0);
    setGameState('gameover');
  }, []);

  const startStage = async (stageLvl: number) => {
    if (!playerName.trim()) {
      toast.error('Ismingizni kiriting!');
      return;
    }
    const stageConfig = TRIVIA_STAGES.find(s => s.level === stageLvl) || TRIVIA_STAGES[0];
    setCurrentStageLevel(stageLvl);

    try {
      const fetched = await fetchOpenTriviaQuestions(stageConfig.categoryKey, stageConfig.difficulty, stageConfig.targetQuestions);
      setQuestions(fetched);
      setCurrentQIndex(0);
      syncScore(0);
      syncLives(3);
      setCombo(0);
      setTimeLeft(30);
      setFeedback(null);
      setClickedOption(null);
      setMascotQuote("Diqqat bilan o'qi va to'g'ri javobni tanla! ✨");
      setGameState('playing');

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 8 && prev > 1) gameSound.playTick(prev <= 4);
          if (prev <= 1) {
            // Vaqt tugadi — xato javob kabi (jon ketadi), o'yin to'xtamaydi
            setTimeout(() => timeUpRef.current(), 0);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (e) {
      toast.error('Savollarni yuklashda xatolik yuz berdi');
      setGameState('stage_select');
    }
  };

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  // Javob qabul qilingach keyingi savolgacha qayta bosishni e'tiborsiz qoldiramiz (tez ketma-ket bosish ballni ko'paytirmasin)
  const answerLock = useRef(false);

  const handleOptionClick = (option: string) => {
    if (feedback !== null || !questions[currentQIndex]) return;
    if (answerLock.current) return;
    answerLock.current = true;
    setClickedOption(option);
    const q = questions[currentQIndex];
    recordGameAnswer({ gameId: 'global-trivia', isCorrect: option === q.correctAnswer, ...answerMeta(q, q.category || 'Umumiy bilim', q.category || '') });

    if (option === q.correctAnswer) {
      gameSound.playCorrect();
      const newCombo = combo + 1;
      const points = 20 + (newCombo - 1) * 5;
      const newScore = scoreRef.current + points;
      syncScore(newScore);
      setCombo(newCombo);
      setFeedback('correct');
      setMascotQuote(newCombo >= 3 ? `To'g'ri, ${newCombo} ta ketma-ket` : "To'g'ri");

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        setTimeLeft(30);
        if (currentQIndex + 1 >= questions.length) {
          completeVictory(currentStageLevel, newScore);
        } else {
          setCurrentQIndex(prev => prev + 1);
        }
      }, 800);
    } else {
      gameSound.playWrong();
      const newLives = livesRef.current - 1;
      syncLives(newLives);
      setCombo(0);
      setFeedback('wrong');
      setMascotQuote(`${option === TIME_UP ? 'Vaqt tugadi. ' : ''}To'g'ri javob: ${q.correctAnswer}`);

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        if (newLives <= 0) {
          endGameover();
        } else {
          setTimeLeft(30);
          if (currentQIndex + 1 >= questions.length) {
            completeVictory(currentStageLevel, scoreRef.current);
          } else {
            setCurrentQIndex(prev => prev + 1);
          }
        }
      }, 1500);
    }
  };

  /** Savol vaqti tugaganda chaqiriladi: hech qaysi variant tanlanmagan xato javob sifatida */
  const timeUpRef = useRef<() => void>(() => {});
  timeUpRef.current = () => {
    if (gameStateRef.current !== 'playing') return;
    handleOptionClick(TIME_UP);
  };

  const currentQ = questions[currentQIndex];
  return (
    <GameScreen
      gameId="global-trivia"
      muted={isMuted}
      onToggleMute={toggleSound}
      headerExtra={gameState === 'playing' ? <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>{score} ball</HeaderStat> : undefined}
    >
      {gameState === 'stage_select' && (
        <StartPanel gameId="global-trivia" intro="Fan, tabiat, IT, tarix va geografiya bo'yicha savollar. Har savolga 30 soniya va 3 ta jon." name={playerName} onName={setPlayerName}>
          <LevelList
            gameId="global-trivia"
            levels={TRIVIA_STAGES.map(st => ({ level: st.level, name: st.name, detail: `${st.targetQuestions} ta savol` }))}
            unlocked={unlockedStageLevel}
            stars={stageStars}
            disabled={!playerName.trim()}
            onPlay={startStage}
          />
        </StartPanel>
      )}

      {gameState === 'loading' && <Loading text="Savollar tayyorlanmoqda" />}

      {gameState === 'playing' && currentQ && (
        <div className="w-full pb-24">
          <QuizTop gameId="global-trivia" index={currentQIndex} total={questions.length} lives={lives} timeLeft={timeLeft} timeMax={30} />
          <PromptCard>
            <h2 className="text-xl font-semibold leading-relaxed sm:text-2xl">{currentQ.question}</h2>
          </PromptCard>
          <AnswerOptions
            long={currentQ.options.some(o => o.length > 28)}
            options={currentQ.options}
            disabled={feedback !== null}
            onPick={handleOptionClick}
            stateOf={opt => feedback === null ? 'idle' : opt === currentQ.correctAnswer ? 'correct' : opt === clickedOption ? 'wrong' : 'dim'}
          />
          <FeedbackBar tone={feedback} text={mascotQuote} />
        </div>
      )}

      {gameState === 'stage_victory' && (
        <ResultPanel
          gameId="global-trivia"
          passed
          stars={Math.max(1, lives)}
          title={`${currentStageLevel}-bosqich o'tildi`}
          text={`${questions.length} ta savoldan ${lives} ta jon bilan chiqdingiz.`}
          score={score}
          primary={currentStageLevel < 5 ? { label: 'Keyingi bosqich', onClick: () => startStage(currentStageLevel + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}

      {gameState === 'gameover' && (
        <ResultPanel
          gameId="global-trivia"
          passed={false}
          stars={0}
          title="Jonlar tugadi"
          text="Xato javobda yoki vaqt tugaganda bitta jon ketadi. Bosqichni qaytadan o'ynab ko'ring."
          score={score}
          primary={{ label: 'Qayta urinish', onClick: () => startStage(currentStageLevel) }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}
    </GameScreen>
  );
};

export default GlobalTrivia;
