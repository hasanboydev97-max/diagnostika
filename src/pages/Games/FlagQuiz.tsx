import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { GameScreen, StartPanel, LevelList, QuizTop, PromptCard, AnswerOptions, FeedbackBar, ResultPanel, Loading } from '../../components/games/kit/GameKit';
import confetti from 'canvas-confetti';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { fetchCountriesQuizData, type CountryQuizItem } from '../../services/countriesService';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import { HeaderStat } from '../../components/games/ui/GameHeader';

/** Vaqt tugaganini bildiruvchi belgi (hech qachon to'g'ri javob bo'la olmaydi) */
const TIME_UP = '\u0000time-up';

interface QuizStage {
  level: number;
  name: string;
  count: number;
}

const STAGES: QuizStage[] = [
  { level: 1, name: 'Taniqli davlatlar', count: 5 },
  { level: 2, name: 'Dunyo poytaxtlari', count: 7 },
  { level: 3, name: "Qit'alar bo'ylab", count: 8 },
  { level: 4, name: 'Zukko geograf', count: 10 },
  { level: 5, name: 'Geografiya ustasi', count: 12 },
];

export const FlagQuiz = () => {
  const navigate = useNavigate();
  const [gameState, setGameState] = useState<'stage_select' | 'loading' | 'playing' | 'stage_victory' | 'gameover'>('stage_select');
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [currentStageLevel, setCurrentStageLevel] = useState<number>(1);
  const [unlockedStageLevel, setUnlockedStageLevel] = useState<number>(1);
  const [stageStars, setStageStars] = useState<Record<number, number>>({});

  const [countries, setCountries] = useState<CountryQuizItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(25);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [clickedOption, setClickedOption] = useState<string | null>(null);
  const [mascotQuote, setMascotQuote] = useState("Bayroqqa qarab poytaxtni topa olasanmi? 🗺️");
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('hb_flag_quiz_stages');
      if (saved) {
        const parsed = JSON.parse(saved);
        setUnlockedStageLevel(parsed.unlockedStageLevel || 1);
        setStageStars(parsed.stageStars || {});
      }
    } catch (_) {}
  }, []);

  const syncScore = (v: number) => { scoreRef.current = v; setScore(v); };
  const syncLives = (v: number) => { livesRef.current = v; setLives(v); };

  const toggleSound = () => setIsMuted(gameSound.toggleMute());

  const completeVictory = useCallback((stageLvl: number, finalScore: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    syncScore(finalScore);
    const earnedStars = Math.max(1, livesRef.current);
    const nextUnlocked = Math.max(unlockedStageLevel, Math.min(5, stageLvl + 1));
    const newStageStars = { ...stageStars, [stageLvl]: Math.max(stageStars[stageLvl] || 0, earnedStars) };

    setUnlockedStageLevel(nextUnlocked);
    setStageStars(newStageStars);

    try {
      localStorage.setItem('hb_flag_quiz_stages', JSON.stringify({
        unlockedStageLevel: nextUnlocked,
        stageStars: newStageStars
      }));
    } catch (_) {}

    gameSound.playVictory();
    finishStage('flag-quiz', earnedStars);
    confetti({ particleCount: 130, spread: 90, origin: { y: 0.5 } });
    setGameState('stage_victory');
  }, [unlockedStageLevel, stageStars]);

  const endGameover = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    gameSound.playGameOver();
    finishStage('flag-quiz', 0);
    setGameState('gameover');
  }, []);

  const startStage = async (stageLvl: number) => {
    if (!playerName.trim()) {
      toast.error('Ismingizni kiriting!');
      return;
    }
    const stageConfig = STAGES.find(s => s.level === stageLvl) || STAGES[0];
    setCurrentStageLevel(stageLvl);

    try {
      // 1–2-bosqich: taniqli davlatlar, 3-bosqich: o'rtacha ham, 4–5: barcha 195 davlat
      const maxDifficulty = stageLvl <= 2 ? 1 : stageLvl === 3 ? 2 : 3;
      const data = await fetchCountriesQuizData(stageConfig.count, maxDifficulty);
      setCountries(data);
      setCurrentIdx(0);
      syncScore(0);
      syncLives(3);
      setCombo(0);
      setTimeLeft(25);
      setFeedback(null);
      setClickedOption(null);
      setMascotQuote("Qaysi davlat poytaxti? Diqqat bilan qara! 📍");
      setGameState('playing');

      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 7 && prev > 1) gameSound.playTick(prev <= 4);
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
    if (feedback !== null || !countries[currentIdx]) return;
    if (answerLock.current) return;
    answerLock.current = true;
    setClickedOption(option);
    const item = countries[currentIdx];
    recordGameAnswer({ gameId: 'flag-quiz', isCorrect: option === item.capital, ...answerMeta(item, 'Geografiya', item.region) });

    if (option === item.capital) {
      gameSound.playCorrect();
      const newCombo = combo + 1;
      const points = 15 + (newCombo - 1) * 5;
      const newScore = scoreRef.current + points;
      syncScore(newScore);
      setCombo(newCombo);
      setFeedback('correct');
      setMascotQuote(newCombo >= 3 ? `To'g'ri, ${newCombo} ta ketma-ket` : "To'g'ri");

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        setTimeLeft(25);
        if (currentIdx + 1 >= countries.length) {
          completeVictory(currentStageLevel, newScore);
        } else {
          setCurrentIdx(prev => prev + 1);
        }
      }, 800);
    } else {
      gameSound.playWrong();
      const newLives = livesRef.current - 1;
      syncLives(newLives);
      setCombo(0);
      setFeedback('wrong');
      setMascotQuote(`${option === TIME_UP ? 'Vaqt tugadi. ' : ''}${item.name} poytaxti: ${item.capital}`);

      setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        if (newLives <= 0) {
          endGameover();
        } else {
          setTimeLeft(25);
          if (currentIdx + 1 >= countries.length) {
            completeVictory(currentStageLevel, scoreRef.current);
          } else {
            setCurrentIdx(prev => prev + 1);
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

  const currentCountry = countries[currentIdx];

  const stars = Math.max(1, lives);

  return (
    <GameScreen
      gameId="flag-quiz"
      muted={isMuted}
      onToggleMute={toggleSound}
      headerExtra={gameState === 'playing' ? <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>{score} ball</HeaderStat> : undefined}
    >
      {gameState === 'stage_select' && (
        <StartPanel gameId="flag-quiz" intro="Davlatning bayrog'iga qarab, uning poytaxtini toping. Har savolga 25 soniya va 3 ta jon." name={playerName} onName={setPlayerName}>
          <LevelList
            gameId="flag-quiz"
            levels={STAGES.map(st => ({ level: st.level, name: st.name, detail: `${st.count} ta davlat` }))}
            unlocked={unlockedStageLevel}
            stars={stageStars}
            disabled={!playerName.trim()}
            onPlay={startStage}
          />
        </StartPanel>
      )}

      {gameState === 'loading' && <Loading text="Bayroqlar yuklanmoqda" />}

      {gameState === 'playing' && currentCountry && (
        <div className="w-full pb-24">
          <QuizTop gameId="flag-quiz" index={currentIdx} total={countries.length} lives={lives} timeLeft={timeLeft} timeMax={25} />
          <PromptCard hint={`Qit'a: ${currentCountry.region}`}>
            <img src={currentCountry.flagSvg} alt={`${currentCountry.name} bayrog'i`} className="h-28 w-auto max-w-full rounded-xl border-2 border-line object-cover sm:h-32" />
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight">{currentCountry.name}</h2>
            <p className="mt-1 text-base text-muted">Bu davlatning poytaxti qaysi?</p>
          </PromptCard>
          <AnswerOptions
            options={currentCountry.options}
            disabled={feedback !== null}
            onPick={handleOptionClick}
            stateOf={opt => feedback === null ? 'idle' : opt === currentCountry.capital ? 'correct' : opt === clickedOption ? 'wrong' : 'dim'}
          />
          <FeedbackBar tone={feedback} text={mascotQuote} />
        </div>
      )}

      {gameState === 'stage_victory' && (
        <ResultPanel
          gameId="flag-quiz"
          passed
          stars={stars}
          title={`${currentStageLevel}-bosqich o'tildi`}
          text={`${countries.length} ta davlatdan ${lives} ta jon bilan chiqdingiz.`}
          score={score}
          primary={currentStageLevel < 5 ? { label: 'Keyingi bosqich', onClick: () => startStage(currentStageLevel + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}

      {gameState === 'gameover' && (
        <ResultPanel
          gameId="flag-quiz"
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

export default FlagQuiz;
