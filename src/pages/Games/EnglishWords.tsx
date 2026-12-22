import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trophy, Flame } from 'lucide-react';
import { GameScreen, StartPanel, InfoRow, QuizTop, PromptCard, AnswerOptions, FeedbackBar, ResultPanel, TopScores } from '../../components/games/kit/GameKit';
import { toast } from 'sonner';
import { WORD_BANK, type WordPair } from '../../data/games/englishWords';
import { useGameContent } from '../../hooks/useGameContent';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { HeaderStat } from '../../components/games/ui/GameHeader';
import TwoPlayerLobby from '../../components/games/ui/TwoPlayerLobby';
import { DuelLiveBar, DuelResult } from '../../components/games/ui/RaceDuelPanel';
import RoomOverlay from '../../components/games/ui/RoomOverlay';
import { useRaceDuel } from '../../lib/gameRoom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'english-words';
const GAME_DURATION = 60;

interface GameRecord {
  _id: string;
  playerName: string;
  score: number;
  createdAt: string;
}


// ─── Vocabulary Bank ───────────────────────────────────────────────────────────────────────────
// Each entry: uzbek word, correct English translation, 3 plausible WRONG options.
// Verified against authoritative Uzbek-English dictionaries.


// Fisher-Yates shuffle
function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EnglishWords = () => {
  // Kontent serverdan olinadi (o'qituvchi yangi so'z/savol qo'shsa deploy'siz chiqadi); server ishlamasa — o'rnatilgan ro'yxat
  const { items: contentItems } = useGameContent<WordPair>('english-words', WORD_BANK, { limit: 200 });
  const bankRef = useRef(contentItems);
  // Bellashuvda ikkala o'yinchi xona egasining bitta to'plamidan o'ynaydi (server so'zlarni har kimga tasodifiy beradi)
  const deckRef = useRef<WordPair[] | null>(null);
  bankRef.current = deckRef.current ?? contentItems;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const invitedPin = (params.get('room') || '').replace(/\D/g, '').slice(0, 6);
  const [gameState, setGameState] = useState<'start' | 'lobby' | 'playing' | 'gameover'>(() => (invitedPin ? 'lobby' : 'start'));
  // Bellashuvda ikkala o'yinchi bir xil seed'li generatordan foydalanadi — savollar bir xil chiqadi
  const rngRef = useRef<() => number>(Math.random);
  const duelDoneRef = useRef<(score: number) => void>(() => {});
  const inDuelRef = useRef(false);
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());
  const [leaderboard, setLeaderboard] = useState<GameRecord[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [clickedOption, setClickedOption] = useState<string | null>(null);
  const [currentWord, setCurrentWord] = useState<WordPair & { displayOptions: string[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const nameRef = useRef('');
  // Javob qabul qilingach keyingi savolgacha qayta bosishni e'tiborsiz qoldiramiz (tez ketma-ket bosish ballni ko'paytirmasin)
  const answerLock = useRef(false);
  const endedRef = useRef(true);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track used indices to avoid repeating words in a session
  const usedIndices = useRef<Set<number>>(new Set());

  const syncScore = (v: number) => { scoreRef.current = v; setScore(v); };
  const syncLives = (v: number) => { livesRef.current = v; setLives(v); };

  const pickNextWord = useCallback(() => {
    // Reset pool if all words used
    if (usedIndices.current.size >= bankRef.current.length) {
      usedIndices.current.clear();
    }
    let idx: number;
    do { idx = Math.floor(rngRef.current() * bankRef.current.length); }
    while (usedIndices.current.has(idx));
    usedIndices.current.add(idx);

    const word = bankRef.current[idx];
    const displayOptions = shuffle([word.english, ...word.options], rngRef.current);
    setCurrentWord({ ...word, displayOptions });
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/games/leaderboard/${GAME_ID}`);
      if (res.ok) setLeaderboard(await res.json());
    } catch (_) { /* silent fail */ }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
    return () => { if (timerRef.current) clearInterval(timerRef.current); if (nextTimer.current) clearTimeout(nextTimer.current); };
  }, [fetchLeaderboard]);

  const saveScore = useCallback(async (finalScore: number, name: string) => {
    if (finalScore <= 0) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/games/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: name.trim().toUpperCase(),
          gameId: GAME_ID,
          score: finalScore,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('[EnglishWords] saveScore failed:', err);
        toast.error('Natija saqlanmadi. Internet aloqasini tekshiring.', { duration: 4000 });
      } else {
        await fetchLeaderboard();
      }
    } catch (e) {
      console.error('[EnglishWords] saveScore network error:', e);
      toast.error('Server bilan aloqa yo\'q. Natija saqlanmadi.', { duration: 4000 });
    } finally {
      setSaving(false);
    }
  }, [fetchLeaderboard]);

  const endGame = useCallback((finalScore?: number, name?: string) => {
    if (endedRef.current) return; // vaqt va oxirgi jon bir lahzada tugasa ham bitta natija
    endedRef.current = true;
    if (nextTimer.current) clearTimeout(nextTimer.current);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const s = finalScore ?? scoreRef.current;
    const n = name ?? nameRef.current;
    if (livesRef.current > 0 && s > 0) gameSound.playVictory(); else gameSound.playGameOver();
    // Bellashuv yo'l bosqichi emas: «Bosqich bajarildi» oynasi duel natijasini yopib qo'ymasin
    if (inDuelRef.current) duelDoneRef.current(s);
    else finishStage('english-words', livesRef.current > 0 && s > 0 ? Math.min(3, Math.max(1, livesRef.current)) : 0);
    setGameState('gameover');
    fetchLeaderboard();
    saveScore(s, n);
  }, [fetchLeaderboard, saveScore]);

  const startGame = useCallback((duelRound?: { rng: () => number; deck: WordPair[] | null; name: string }) => {
    if (!duelRound && !playerName.trim()) { toast.error('Ismingizni kiriting'); return; }
    inDuelRef.current = Boolean(duelRound);
    rngRef.current = duelRound?.rng ?? Math.random;
    deckRef.current = duelRound ? duelRound.deck ?? WORD_BANK : null;
    if (deckRef.current) bankRef.current = deckRef.current;
    nameRef.current = playerName.trim() || duelRound?.name || '';
    endedRef.current = false;
    answerLock.current = false;
    if (nextTimer.current) clearTimeout(nextTimer.current);
    syncScore(0);
    syncLives(3);
    setCombo(0);
    setTimeLeft(GAME_DURATION);
    setFeedback(null);
    setClickedOption(null);
    usedIndices.current.clear();
    gameSound.playStart();
    setGameState('playing');
    pickNextWord();

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 10 && prev > 1) gameSound.playTick(prev <= 4);
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          endGame(scoreRef.current, nameRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [playerName, pickNextWord, endGame]);

  // ─── Do'st bilan bellashuv (PIN orqali) ───
  const startRef = useRef(startGame);
  startRef.current = startGame;
  const meRef = useRef('');
  const duel = useRaceDuel<WordPair>(GAME_ID, {
    onStart: (rng, deck) => startRef.current({ rng, deck, name: meRef.current }),
    onRoundOver: () => endGame(),
    onRestoreWaiting: () => setGameState('lobby'),
  });
  const duelRoom = duel.room;
  meRef.current = duelRoom.me?.name || '';
  const myName = playerName.trim() || meRef.current || 'Siz';
  duelDoneRef.current = (s: number) => { if (duel.active) duelRoom.sendProgress(s, true); };
  useEffect(() => {
    if (duel.active && gameState === 'playing') duelRoom.sendProgress(score);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, duel.active, gameState]);
  useEffect(() => {
    // O'yin yoki natija paytida yopilsa — xabar beramiz, o'yinchi oxirigacha o'ynaydi va natijasini ko'radi
    if (duelRoom.status === 'closed' && gameState === 'playing') toast(`${duelRoom.error}. O'yinni oxirigacha o'ynashingiz mumkin.`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duelRoom.status]);
  const exitDuel = () => {
    duel.exit();
    inDuelRef.current = false;
    deckRef.current = null;
    endedRef.current = true;
    if (nextTimer.current) clearTimeout(nextTimer.current);
    if (invitedPin) setParams({}, { replace: true });
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    setGameState('start');
  };


  const handleOptionClick = (option: string) => {
    if (feedback !== null || !currentWord) return;
    if (answerLock.current) return;
    answerLock.current = true;
    setClickedOption(option);
    recordGameAnswer({ gameId: 'english-words', isCorrect: option === currentWord.english, ...answerMeta(currentWord, 'Ingliz tili', '') });

    if (option === currentWord.english) {
      const points = 10 + combo * 2;
      const newScore = scoreRef.current + points;
      syncScore(newScore);
      if (combo + 1 >= 3) gameSound.playCombo(combo + 1); else gameSound.playCorrect();
      setCombo(prev => prev + 1);
      setFeedback('correct');
      nextTimer.current = setTimeout(() => { setFeedback(null); answerLock.current = false; setClickedOption(null); pickNextWord(); }, 650);
    } else {
      const newLives = livesRef.current - 1;
      syncLives(newLives);
      setCombo(0);
      gameSound.playWrong();
      setFeedback('wrong');
      nextTimer.current = setTimeout(() => {
        setFeedback(null);
        answerLock.current = false;
        setClickedOption(null);
        if (newLives <= 0) {
          endGame(scoreRef.current, nameRef.current);
        } else {
          pickNextWord();
        }
      }, 1400);
    }
  };

  const highestRecord = leaderboard.length > 0 ? leaderboard[0].score : 0;

  return (
    <GameScreen
      gameId="english-words"
      muted={isMuted}
      onToggleMute={() => setIsMuted(gameSound.toggleMute())}
      headerExtra={gameState === 'playing' ? <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>{score} ball</HeaderStat> : undefined}
    >
      {gameState === 'start' && (
        <StartPanel
          gameId="english-words"
          intro="O'zbekcha so'zning inglizcha tarjimasini toping. 60 soniya va 3 ta jon, ketma-ket to'g'ri javoblar qo'shimcha ball beradi."
          name={playerName}
          onName={setPlayerName}
          onStart={() => startGame()}
          secondary={{ label: "Do'st bilan bellashuv", onClick: () => { if (!playerName.trim()) { toast.error('Ismingizni kiriting'); return; } setGameState('lobby'); } }}
        >
          {highestRecord > 0 && <InfoRow icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>Eng yaxshi natija: <b className="tabular-nums">{highestRecord} ball</b></InfoRow>}
        </StartPanel>
      )}

      {gameState === 'lobby' && (
        <TwoPlayerLobby key="lobby" gameId={GAME_ID} room={duelRoom} invitedPin={invitedPin}
          playerName={playerName} onNameChange={setPlayerName}
          onCreate={() => duelRoom.create(playerName.trim(), contentItems.map(w => ({ uzbek: w.uzbek, english: w.english, options: w.options })))}
          onJoin={pin => duelRoom.join(pin, playerName.trim())}
          onBack={exitDuel} note="Ikkalangizga bir xil so'zlar bir xil tartibda chiqadi. Kim ko'p ball to'plasa, o'sha yutadi." />
      )}

      {gameState === 'playing' && currentWord && (
        <div className="w-full pb-24">
          {duel.active && (
            <div className="mb-4">
              <DuelLiveBar me={myName} myScore={score} opp={duel.opponentName}
                oppScore={duel.oppScore} oppDone={duel.oppDone} oppOnline={duel.opponentOnline} />
            </div>
          )}
          <QuizTop gameId="english-words" index={0} label={combo >= 2 ? `${combo} ta ketma-ket to'g'ri` : 'Qolgan vaqt'} lives={lives} timeLeft={timeLeft} timeMax={GAME_DURATION} />
          <motion.div animate={feedback === 'wrong' ? { x: [-8, 8, -6, 6, 0] } : {}} transition={{ duration: 0.3 }}>
            <PromptCard hint="O'zbekchadan inglizchaga">
              {combo >= 2 && <span className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-[#B4501E]"><Flame className="h-4 w-4 fill-[#FB923C]" aria-hidden="true" />+{combo * 2} qo'shimcha ball</span>}
              <motion.p key={currentWord.uzbek} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{currentWord.uzbek}</motion.p>
            </PromptCard>
          </motion.div>
          <AnswerOptions
            options={currentWord.displayOptions}
            disabled={feedback !== null}
            onPick={handleOptionClick}
            stateOf={opt => feedback === null ? 'idle' : opt === currentWord.english ? 'correct' : opt === clickedOption ? 'wrong' : 'dim'}
          />
          <FeedbackBar tone={feedback} text={feedback === 'correct' ? "To'g'ri" : `To'g'ri tarjima: ${currentWord.english}`} />
        </div>
      )}

      {gameState === 'gameover' && duel.active && (
        <div className="w-full max-w-md">
          <DuelResult me={myName} myScore={duel.finalMine ?? score} opp={duel.opponentName} oppScore={duel.oppScore}
            oppDone={duel.oppDone} oppOnline={duel.opponentOnline} closed={duel.closed} rematch={duel.rematch} onRematch={duel.askRematch} onExit={exitDuel} />
        </div>
      )}

      {gameState === 'gameover' && !duel.active && (
        <>
          <ResultPanel
            gameId="english-words"
            passed={lives > 0 && score > 0}
            stars={lives > 0 && score > 0 ? Math.min(3, Math.max(1, lives)) : 0}
            title={lives <= 0 ? 'Jonlar tugadi' : 'Vaqt tugadi'}
            text={score > highestRecord && score > 0 ? 'Yangi rekord.' : saving ? 'Natija saqlanmoqda…' : lives <= 0 ? "Uchta xato qilindi. Yana bir urinib ko'ring." : 'Natijangiz saqlandi.'}
            score={score}
            primary={{ label: "Qayta o'ynash", onClick: () => startGame() }}
            secondary={{ label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
          />
          <TopScores rows={leaderboard} me={playerName} />
        </>
      )}
      <RoomOverlay room={duelRoom} myName={myName} inGame={gameState === 'playing'} />
    </GameScreen>
  );
};

export default EnglishWords;
