import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Trophy, Flame } from 'lucide-react';
import { toast } from 'sonner';
import { GameScreen, StartPanel, LevelList, QuizTop, PromptCard, AnswerOptions, FeedbackBar, ResultPanel } from '../../components/games/kit/GameKit';
import confetti from 'canvas-confetti';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { HeaderStat } from '../../components/games/ui/GameHeader';
import { defaultPlayerName, recordGameAnswer } from '../../lib/gameClass';

interface GameStage {
  level: number;
  name: string;
  targetQuestions: number;
  durationSeconds: number;
  maxOperand: number;
  operators: string[];
}

const STAGES_CONFIG: GameStage[] = [
  { level: 1, name: "Qo'shish", targetQuestions: 5, durationSeconds: 45, maxOperand: 10, operators: ['+'] },
  { level: 2, name: "Qo'shish va ayirish", targetQuestions: 7, durationSeconds: 45, maxOperand: 20, operators: ['+', '-'] },
  { level: 3, name: "Ko'paytirish ham", targetQuestions: 8, durationSeconds: 50, maxOperand: 10, operators: ['+', '-', '×'] },
  { level: 4, name: "Chaqqon hisob", targetQuestions: 10, durationSeconds: 60, maxOperand: 30, operators: ['+', '-', '×'] },
  { level: 5, name: "Hisob ustasi", targetQuestions: 12, durationSeconds: 60, maxOperand: 50, operators: ['+', '-', '×'] }
];

interface FloatingScore {
  id: number;
  text: string;
  color: string;
}

export const MathNinja = () => {
  const navigate = useNavigate();
  const [gameState, setGameState] = useState<'stage_select' | 'playing' | 'stage_victory' | 'gameover'>('stage_select');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [currentStageLevel, setCurrentStageLevel] = useState<number>(1);
  const [unlockedStageLevel, setUnlockedStageLevel] = useState<number>(1);
  const [stageStars, setStageStars] = useState<Record<number, number>>({});

  const [score, setScore]                   = useState(0);
  const [timeLeft, setTimeLeft]             = useState(45);
  const [lives, setLives]                   = useState(3);
  const [combo, setCombo]                   = useState(0);
  const [questionCount, setQuestionCount]   = useState(0);
  const [feedback, setFeedback]             = useState<'correct' | 'wrong' | null>(null);
  const [clickedOption, setClickedOption]   = useState<number | null>(null);
  const [options, setOptions]               = useState<number[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState({ text: '', answer: 0 });
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const [mascotQuote, setMascotQuote]       = useState("Tayyormisan? Qani ketdik! 🥷");
  const [isMuted, setIsMuted]               = useState(gameSound.getMuted());

  const timerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const scoreRef   = useRef(0);
  const livesRef   = useRef(3);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('hb_math_ninja_stages');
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

  const triggerFloatingText = (text: string, color: string) => {
    const id = Date.now() + Math.random();
    setFloatingScores(prev => [...prev, { id, text, color }]);
    setTimeout(() => {
      setFloatingScores(prev => prev.filter(item => item.id !== id));
    }, 900);
  };

  const generateQuestion = useCallback((stageLevel: number) => {
    const config = STAGES_CONFIG.find(s => s.level === stageLevel) || STAGES_CONFIG[0];
    const operator = config.operators[Math.floor(Math.random() * config.operators.length)];
    const maxNum = config.maxOperand;

    let a: number, b: number, answer: number;
    let attempts = 0;
    do {
      if (operator === '+') {
        a = Math.floor(Math.random() * maxNum) + 2;
        b = Math.floor(Math.random() * maxNum) + 2;
        answer = a + b;
      } else if (operator === '-') {
        a = Math.floor(Math.random() * maxNum) + 4;
        b = Math.floor(Math.random() * (a - 2)) + 1;
        answer = a - b;
      } else {
        a = Math.floor(Math.random() * 9) + 2;
        b = Math.floor(Math.random() * 9) + 2;
        answer = a * b;
      }
      attempts++;
    } while (answer <= 0 && attempts < 20);

    setCurrentQuestion({ text: `${a} ${operator} ${b}`, answer });

    const OFFSETS = [2, 3, 4, 5, 7, 8, 10, 12];
    const wrongPool = new Set<number>();
    const shuffledOffsets = [...OFFSETS].sort(() => Math.random() - 0.5);

    for (const base of shuffledOffsets) {
      if (wrongPool.size >= 3) break;
      const sign  = wrongPool.size % 2 === 0 ? 1 : -1;
      const wrong = answer + sign * base;
      if (wrong !== answer && wrong >= 1 && !wrongPool.has(wrong)) {
        wrongPool.add(wrong);
      }
    }
    let fallback = answer + 1;
    while (wrongPool.size < 3) {
      if (fallback !== answer) wrongPool.add(fallback);
      fallback++;
    }

    const allOptions = [answer, ...Array.from(wrongPool)].sort(() => Math.random() - 0.5);
    setOptions(allOptions);
  }, []);

  const completeStageVictory = useCallback((stageLvl: number, finalScore: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    syncScore(finalScore);
    
    const earnedStars = Math.max(1, livesRef.current);
    const nextUnlocked = Math.max(unlockedStageLevel, Math.min(5, stageLvl + 1));
    
    const newStageStars = { ...stageStars, [stageLvl]: Math.max(stageStars[stageLvl] || 0, earnedStars) };
    setUnlockedStageLevel(nextUnlocked);
    setStageStars(newStageStars);

    try {
      localStorage.setItem('hb_math_ninja_stages', JSON.stringify({
        unlockedStageLevel: nextUnlocked,
        stageStars: newStageStars
      }));
    } catch (_) {}

    gameSound.playVictory();
    finishStage('math-ninja', earnedStars);
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.5 } });
    setGameState('stage_victory');
  }, [unlockedStageLevel, stageStars]);

  const endGameover = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    gameSound.playGameOver();
    finishStage('math-ninja', 0);
    setGameState('gameover');
  }, []);

  const startStage = useCallback((stageLvl: number) => {
    if (!playerName.trim()) {
      toast.error('Ismingizni kiriting!');
      return;
    }
    const config = STAGES_CONFIG.find(s => s.level === stageLvl) || STAGES_CONFIG[0];
    setCurrentStageLevel(stageLvl);
    syncScore(0);
    syncLives(3);
    setCombo(0);
    setQuestionCount(0);
    setTimeLeft(config.durationSeconds);
    setFeedback(null);
    setClickedOption(null);
    setMascotQuote("Qani harakat qil! Tezroq hisobla! ⚡");
    setGameState('playing');
    generateQuestion(stageLvl);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 10 && prev > 1) {
          gameSound.playTick(prev <= 4);
        }
        if (prev <= 1) {
          endGameover();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [playerName, generateQuestion, endGameover]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  // Javob qabul qilingach keyingi savolgacha qayta bosishni e'tiborsiz qoldiramiz (tez ketma-ket bosish ballni ko'paytirmasin)
  const answerLock = useRef(false);

  const handleOptionClick = (selected: number) => {
    if (feedback !== null) return;
    if (answerLock.current) return;
    answerLock.current = true;
    setClickedOption(selected);
    const config = STAGES_CONFIG.find(s => s.level === currentStageLevel) || STAGES_CONFIG[0];
    recordGameAnswer({ gameId: 'math-ninja', isCorrect: selected === currentQuestion.answer, subject: 'Matematika', topic: config.name });

    if (selected === currentQuestion.answer) {
      gameSound.playCorrect();
      const newCombo = combo + 1;
      const points   = 10 + (newCombo - 1) * 5;
      const newScore = scoreRef.current + points;
      const newCount = questionCount + 1;
      
      syncScore(newScore);
      setQuestionCount(newCount);
      setCombo(newCombo);
      setFeedback('correct');
      triggerFloatingText(`+${points}`, '#10B981');
      setMascotQuote(newCombo >= 3 ? `To'g'ri, ${newCombo} ta ketma-ket` : `To'g'ri, +${points} ball`);

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        if (newCount >= config.targetQuestions) {
          completeStageVictory(currentStageLevel, newScore);
        } else {
          generateQuestion(currentStageLevel);
        }
      }, 600);
    } else {
      gameSound.playWrong();
      const newLives = livesRef.current - 1;
      syncLives(newLives);
      setCombo(0);
      setFeedback('wrong');
      triggerFloatingText('−1 jon', '#C8312B');
      setMascotQuote(`${currentQuestion.text} = ${currentQuestion.answer}`);

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        if (newLives <= 0) {
          endGameover();
        } else {
          generateQuestion(currentStageLevel);
        }
      }, 1200);
    }
  };

  const currentConfig = STAGES_CONFIG.find(s => s.level === currentStageLevel) || STAGES_CONFIG[0];
  return (
    <GameScreen
      gameId="math-ninja"
      muted={isMuted}
      onToggleMute={toggleSound}
      headerExtra={gameState === 'playing' ? <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>{score} ball</HeaderStat> : undefined}
    >
      {gameState === 'stage_select' && (
        <StartPanel gameId="math-ninja" intro="Vaqt tugashidan oldin misollarni yeching. Xato javobda bitta jon ketadi, ketma-ket to'g'ri javoblar qo'shimcha ball beradi." name={playerName} onName={setPlayerName}>
          <LevelList
            gameId="math-ninja"
            levels={STAGES_CONFIG.map(st => ({ level: st.level, name: st.name, detail: `${st.targetQuestions} ta misol, ${st.durationSeconds} soniya` }))}
            unlocked={unlockedStageLevel}
            stars={stageStars}
            disabled={!playerName.trim()}
            onPlay={startStage}
          />
        </StartPanel>
      )}

      {gameState === 'playing' && (
        <div className="w-full pb-24">
          <QuizTop gameId="math-ninja" index={questionCount} total={currentConfig.targetQuestions} lives={lives} timeLeft={timeLeft} timeMax={currentConfig.durationSeconds} />
          <div className="relative">
            <motion.div animate={feedback === 'wrong' ? { x: [-8, 8, -6, 6, 0] } : {}}>
              <PromptCard hint={combo >= 2 ? <span className="inline-flex items-center gap-1 font-semibold text-[#B4501E]"><Flame className="h-4 w-4 fill-[#FB923C]" aria-hidden="true" />{combo} ta ketma-ket</span> : 'Misolni yeching'}>
                <p className="font-display text-5xl font-semibold tabular-nums tracking-tight sm:text-6xl">{currentQuestion.text} = ?</p>
              </PromptCard>
            </motion.div>
            {floatingScores.map(item => (
              <motion.span key={item.id} aria-hidden="true" initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -40 }} transition={{ duration: 0.8 }}
                className="pointer-events-none absolute right-6 top-8 font-display text-2xl font-semibold" style={{ color: item.color }}>{item.text}</motion.span>
            ))}
          </div>
          <AnswerOptions
            options={options.map(String)}
            disabled={feedback !== null}
            onPick={o => handleOptionClick(Number(o))}
            stateOf={o => feedback === null ? 'idle' : Number(o) === currentQuestion.answer ? 'correct' : Number(o) === clickedOption ? 'wrong' : 'dim'}
          />
          <FeedbackBar tone={feedback} text={mascotQuote} />
        </div>
      )}

      {gameState === 'stage_victory' && (
        <ResultPanel
          gameId="math-ninja"
          passed
          stars={Math.max(1, lives)}
          title={`${currentStageLevel}-bosqich o'tildi`}
          text={`${currentConfig.targetQuestions} ta misol yechildi, ${lives} ta jon qoldi.`}
          score={score}
          primary={currentStageLevel < 5 ? { label: 'Keyingi bosqich', onClick: () => startStage(currentStageLevel + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}

      {gameState === 'gameover' && (
        <ResultPanel
          gameId="math-ninja"
          passed={false}
          stars={0}
          title={timeLeft <= 0 ? 'Vaqt tugadi' : 'Jonlar tugadi'}
          text={`${questionCount} ta misol yechildi. Bosqichni o'tish uchun ${currentConfig.targetQuestions} ta kerak.`}
          score={score}
          primary={{ label: 'Qayta urinish', onClick: () => startStage(currentStageLevel) }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}
    </GameScreen>
  );
};

export default MathNinja;
