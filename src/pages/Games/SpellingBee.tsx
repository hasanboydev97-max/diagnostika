import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy, Volume2, Delete } from 'lucide-react';
import { toast } from 'sonner';
import { GameScreen, StartPanel, LevelList, QuizTop, PromptCard, FeedbackBar, ResultPanel, Loading, gameTheme } from '../../components/games/kit/GameKit';
import confetti from 'canvas-confetti';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { fetchAudioSpellingWord, type AudioSpellingItem } from '../../services/dictionaryService';
import { SPELLING_WORDS_LIST } from '../../data/games/spellingBee';
import { tts } from '../../utils/textToSpeech';
import { useGameContent } from '../../hooks/useGameContent';
import { recordGameAnswer, answerMeta, defaultPlayerName } from '../../lib/gameClass';
import { HeaderStat } from '../../components/games/ui/GameHeader';


export const SpellingBee = () => {
  const navigate = useNavigate();
  const theme = gameTheme('spelling-bee');
  const [spell, setSpell] = useState<'correct' | 'wrong' | null>(null);
  // So'zlar serverdan (bosqich = payload.level); server ishlamasa yoki bosqich bo'sh bo'lsa — o'rnatilgan ro'yxat
  const { items: serverWords, source: wordsSource } = useGameContent<{ word: string; level: number }>(
    'spelling-bee', [], { limit: 200 },
  );
  const levelWordsRef = useRef<string[][]>(SPELLING_WORDS_LIST);
  levelWordsRef.current = wordsSource === 'server'
    ? SPELLING_WORDS_LIST.map((fallback, i) => {
        const words = serverWords.filter(w => (w.level || 1) === i + 1).map(w => w.word.toUpperCase());
        return words.length >= 5 ? words : fallback;
      })
    : SPELLING_WORDS_LIST;
  const [gameState, setGameState] = useState<'stage_select' | 'loading' | 'playing' | 'stage_victory' | 'gameover'>('stage_select');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [currentStageLevel, setCurrentStageLevel] = useState<number>(1);
  const [unlockedStageLevel, setUnlockedStageLevel] = useState<number>(1);
  const [stageStars, setStageStars] = useState<Record<number, number>>({});

  const [currentWordItem, setCurrentWordItem] = useState<AudioSpellingItem | null>(null);
  const [stageWords, setStageWords] = useState<string[]>([]);
  const [wordIndex, setWordIndex] = useState(0);

  const [userLetters, setUserLetters] = useState<string[]>([]);
  const lettersRef = useRef<string[]>([]);
  const poolRef = useRef<string[]>([]);
  const checkingRef = useRef(false); // so'z to'lib tekshirilayotganda harf qo'shib/o'chirib bo'lmaydi
  const [shuffledPool, setShuffledPool] = useState<string[]>([]);

  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(35);
  const [lives, setLives] = useState(3);
  const [mascotQuote, setMascotQuote] = useState("Ovozni eshit va harflarni to'g'ri yig'! 🎧");
  const [isMuted, setIsMuted] = useState(gameSound.getMuted());

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('hb_spelling_bee_stages');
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

  const playWordAudio = (wordText?: string, audioUrl?: string) => {
    if (isMuted) return;
    const text = wordText || currentWordItem?.word || '';
    const url = audioUrl || currentWordItem?.audioUrl;
    if (!text && !url) return;

    // Zaxira: brauzerning eng sifatli ingliz ovozi (sekinroq — aniq eshitilsin)
    let fellBack = false;
    const speak = () => {
      if (fellBack || !text) return;
      fellBack = true;
      tts.speak(text.toLowerCase(), { lang: 'en-US', rate: 0.85 });
    };

    tts.stop();
    audioRef.current?.pause();

    // 1. Avval lug'atdagi haqiqiy ona tili egasi yozuvi — robot ovozidan ancha tabiiy
    if (url) {
      const audio = new Audio(url);
      audio.volume = gameSound.getVolume();
      audioRef.current = audio;
      audio.onerror = speak;
      audio.play().catch(speak);
      return;
    }
    // 2. Yozuv bo'lmasa — TTS
    speak();
  };

  const loadWord = async (word: string) => {
    setGameState('loading');
    const item = await fetchAudioSpellingWord(word.toLowerCase());
    setCurrentWordItem(item);
    setUserLetters([]);
    lettersRef.current = [];
    checkingRef.current = false;

    // Prepare letter tiles pool + random extra letters
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lettersArr = item.word.split('');
    const extraCount = Math.max(2, 8 - lettersArr.length);
    const extraLetters: string[] = [];
    for (let i = 0; i < extraCount; i++) {
      extraLetters.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }

    const fullPool = [...lettersArr, ...extraLetters].sort(() => Math.random() - 0.5);
    setShuffledPool(fullPool);
    poolRef.current = fullPool;
    setGameState('playing');
    setTimeout(() => {
      playWordAudio(item.word, item.audioUrl);
    }, 150);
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
      localStorage.setItem('hb_spelling_bee_stages', JSON.stringify({
        unlockedStageLevel: nextUnlocked,
        stageStars: newStageStars
      }));
    } catch (_) {}

    gameSound.playVictory();
    finishStage('spelling-bee', earnedStars);
    confetti({ particleCount: 130, spread: 90, origin: { y: 0.5 } });
    setGameState('stage_victory');
  }, [unlockedStageLevel, stageStars]);

  const endGameover = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    gameSound.playGameOver();
    finishStage('spelling-bee', 0);
    setGameState('gameover');
  }, []);

  const startStage = async (stageLvl: number) => {
    if (!playerName.trim()) {
      toast.error('Ismingizni kiriting!');
      return;
    }
    const rawWords = levelWordsRef.current[stageLvl - 1] || levelWordsRef.current[0];
    const words = [...rawWords].sort(() => Math.random() - 0.5).slice(0, 5);
    setStageWords(words);
    setCurrentStageLevel(stageLvl);
    setWordIndex(0);
    syncScore(0);
    syncLives(3);
    setTimeLeft(35);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 7 && prev > 1) gameSound.playTick(prev <= 4);
        if (prev <= 1) {
          endGameover();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    await loadWord(words[0]);
  };

  // Sahifadan chiqilganda taymer, talaffuz va TTS to'xtatiladi
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); tts.stop(); audioRef.current?.pause(); }, []);

  const handleLetterClick = (letter: string, poolIdx: number) => {
    if (!currentWordItem || checkingRef.current) return;
    if (poolRef.current[poolIdx] !== letter) return; // eskirgan bosish
    gameSound.playKey();

    const newPicked = [...lettersRef.current, letter];
    lettersRef.current = newPicked;
    setUserLetters(newPicked);

    // Remove letter from pool
    const newPool = [...poolRef.current];
    newPool.splice(poolIdx, 1);
    poolRef.current = newPool;
    setShuffledPool(newPool);

    // Check if word length matches
    if (newPicked.length === currentWordItem.word.length) {
      checkingRef.current = true;
      const builtWord = newPicked.join('');
      recordGameAnswer({ gameId: 'spelling-bee', isCorrect: builtWord === currentWordItem.word, ...answerMeta(null, 'Ingliz tili', `${currentStageLevel}-bosqich`) });
      if (builtWord === currentWordItem.word) {
        gameSound.playCorrect();
        const newScore = scoreRef.current + 25;
        syncScore(newScore);
        setMascotQuote("To'g'ri yozildi");
        setSpell('correct');

        setTimeout(async () => {
          setSpell(null);
          if (wordIndex + 1 >= stageWords.length) {
            completeVictory(currentStageLevel, newScore);
          } else {
            const nextIdx = wordIndex + 1;
            setWordIndex(nextIdx);
            setTimeLeft(35);
            await loadWord(stageWords[nextIdx]);
          }
        }, 900);
      } else {
        gameSound.playWrong();
        const newLives = livesRef.current - 1;
        syncLives(newLives);
        setMascotQuote(`To'g'ri yozilishi: ${currentWordItem.word}`);
        setSpell('wrong');

        setTimeout(async () => {
          setSpell(null);
          if (newLives <= 0) {
            endGameover();
          } else {
            if (wordIndex + 1 >= stageWords.length) {
              completeVictory(currentStageLevel, scoreRef.current);
            } else {
              const nextIdx = wordIndex + 1;
              setWordIndex(nextIdx);
              setTimeLeft(35);
              await loadWord(stageWords[nextIdx]);
            }
          }
        }, 1700);
      }
    }
  };

  /** Tanlangan harfni qaytarib olish (adashib bosilganini tuzatish uchun) */
  const removeLetterAt = (idx: number) => {
    if (checkingRef.current || idx < 0 || idx >= lettersRef.current.length) return;
    const letter = lettersRef.current[idx];
    const next = lettersRef.current.filter((_, i) => i !== idx);
    lettersRef.current = next;
    setUserLetters(next);
    poolRef.current = [...poolRef.current, letter];
    setShuffledPool(poolRef.current);
    gameSound.playFlip();
  };

  // Kompyuterda klaviaturadan yozish: harf — tanlash, Backspace — oxirgisini o'chirish
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (gameState !== 'playing' || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Backspace') { e.preventDefault(); removeLetterAt(lettersRef.current.length - 1); return; }
    if (/^[a-zA-Z]$/.test(e.key)) {
      const idx = poolRef.current.indexOf(e.key.toUpperCase());
      if (idx >= 0) handleLetterClick(poolRef.current[idx], idx);
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <GameScreen
      gameId="spelling-bee"
      muted={isMuted}
      onToggleMute={toggleSound}
      headerExtra={gameState === 'playing' ? <HeaderStat icon={<Trophy className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />}>{score} ball</HeaderStat> : undefined}
    >
      {gameState === 'stage_select' && (
        <StartPanel gameId="spelling-bee" intro="Inglizcha so'zning talaffuzini tinglang va uni harfma-harf yig'ing. Har so'zga 35 soniya va 3 ta jon." name={playerName} onName={setPlayerName}>
          <LevelList
            gameId="spelling-bee"
            levels={[1, 2, 3, 4, 5].map(l => ({ level: l, name: ['Oson so\'zlar', 'Kundalik so\'zlar', 'Maktab so\'zlari', 'Uzunroq so\'zlar', 'Qiyin so\'zlar'][l - 1], detail: "5 ta so'z" }))}
            unlocked={unlockedStageLevel}
            stars={stageStars}
            disabled={!playerName.trim()}
            onPlay={startStage}
          />
        </StartPanel>
      )}

      {gameState === 'loading' && <Loading text="Talaffuz yuklanmoqda" />}

      {gameState === 'playing' && currentWordItem && (
        <div className="w-full pb-24">
          <QuizTop gameId="spelling-bee" index={wordIndex} total={stageWords.length} lives={lives} timeLeft={timeLeft} timeMax={35} />
          <PromptCard hint="Klaviaturadan ham yozish mumkin">
            <button
              type="button"
              onClick={() => playWordAudio(currentWordItem.word, currentWordItem.audioUrl)}
              aria-label="Talaffuzni qayta eshitish"
              className="flex h-20 w-20 items-center justify-center rounded-full text-white transition-transform active:translate-y-1 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink cursor-pointer"
              style={{ backgroundColor: theme.color, boxShadow: `0 6px 0 ${theme.lip}` }}
            >
              <Volume2 className="h-10 w-10" aria-hidden="true" />
            </button>
            <p className="mt-4 text-base font-semibold">Tinglang va so'zni yig'ing</p>
            {currentWordItem.phonetic && <p className="mt-1 rounded-full bg-paper px-3 py-1 text-sm text-muted">{currentWordItem.phonetic}</p>}
          </PromptCard>

          <div className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Yig'ilgan so'z">
            {[...Array(currentWordItem.word.length)].map((_, idx) => {
              const letter = userLetters[idx] || '';
              const tone = spell === 'correct' ? 'border-tick bg-tick-soft text-[#13512E]' : spell === 'wrong' ? 'border-pen bg-pen-soft text-[#8F1F1A]' : letter ? 'border-graphite/40 bg-white' : 'border-dashed border-line bg-white/60';
              return (
                <button key={idx} type="button" onClick={() => removeLetterAt(idx)} disabled={!letter}
                  aria-label={letter ? `${letter} harfini qaytarish` : `${idx + 1}-katak, bo'sh`}
                  className={`flex h-14 w-11 items-center justify-center rounded-xl border-2 font-display text-2xl font-semibold transition-colors sm:w-12 disabled:cursor-default focus-visible:outline-2 focus-visible:outline-ink cursor-pointer ${tone}`}>
                  {letter}
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {shuffledPool.map((lettr, pIdx) => (
              <button key={pIdx} type="button" onClick={() => handleLetterClick(lettr, pIdx)}
                className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-line bg-white font-display text-2xl font-semibold transition-[transform,box-shadow] duration-75 active:translate-y-[4px] active:!shadow-none focus-visible:outline-3 focus-visible:outline-ink cursor-pointer"
                style={{ boxShadow: '0 4px 0 #D5DCE6' }}>
                {lettr}
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-center">
            <button type="button" onClick={() => removeLetterAt(userLetters.length - 1)} disabled={!userLetters.length}
              className="flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted hover:bg-white hover:text-graphite disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
              <Delete className="h-5 w-5" aria-hidden="true" />Oxirgi harfni o'chirish
            </button>
          </div>
          <FeedbackBar tone={spell} text={mascotQuote} />
        </div>
      )}

      {gameState === 'stage_victory' && (
        <ResultPanel
          gameId="spelling-bee"
          passed
          stars={Math.max(1, lives)}
          title={`${currentStageLevel}-bosqich o'tildi`}
          text={`${stageWords.length} ta so'z, ${lives} ta jon qoldi.`}
          score={score}
          primary={currentStageLevel < 5 ? { label: 'Keyingi bosqich', onClick: () => startStage(currentStageLevel + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}

      {gameState === 'gameover' && (
        <ResultPanel
          gameId="spelling-bee"
          passed={false}
          stars={0}
          title={timeLeft <= 0 ? 'Vaqt tugadi' : 'Jonlar tugadi'}
          text="So'zni qayta tinglash uchun karnay tugmasini bosing. Bosqichni qaytadan o'ynab ko'ring."
          score={score}
          primary={{ label: 'Qayta urinish', onClick: () => startStage(currentStageLevel) }}
          secondary={{ label: 'Bosqichlar', onClick: () => setGameState('stage_select') }}
        />
      )}
    </GameScreen>
  );
};

export default SpellingBee;
