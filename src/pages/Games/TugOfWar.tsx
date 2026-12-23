import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Timer, Smartphone, Users } from 'lucide-react';
import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { GameScreen, LevelList, PAPER, ResultPanel, StartPanel } from '../../components/games/kit/GameKit';
import { PressButton } from '../../components/games/journey/PressButton';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';
import RoomOverlay from '../../components/games/ui/RoomOverlay';
import TwoPlayerLobby from '../../components/games/ui/TwoPlayerLobby';
import { DuelResult } from '../../components/games/ui/RaceDuelPanel';
import AnswerSide from '../../components/games/tug/AnswerSide';
import TugStage from '../../components/games/tug/TugStage';
import { DURATION, LEVELS, WIN_LEAD, botDelay, levelOf, outcome, starsFor } from '../../games/tug/engine';
import { finishStage } from '../../lib/journey';
import { defaultPlayerName, markGameStart, recordGameAnswer } from '../../lib/gameClass';
import { useRaceDuel } from '../../lib/gameRoom';
import { gameSound } from '../../utils/gameSound';

const GAME_ID = 'arqon-tortish';
const STORAGE = 'hb_tug_stages';
const LEFT = { color: '#1F3A93', lip: '#14275F' };
const RIGHT = { color: '#B4501E', lip: '#7A3312' };

type Phase = 'start' | 'lobby' | 'playing' | 'over';
/** ai — kompyuterga qarshi; local — bitta ekranda 2 kishi; online — xona orqali */
type Mode = 'ai' | 'local' | 'online';
type Scores = readonly [number, number];
interface Saved { unlocked: number; stars: Record<number, number> }

const loadSaved = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    return { unlocked: Math.min(LEVELS.length, Math.max(1, Number(s?.unlocked) || 1)), stars: s?.stars || {} };
  } catch { return { unlocked: 1, stars: {} }; }
};

export default function TugOfWar() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const invitedPin = (params.get('room') || '').replace(/\D/g, '').slice(0, 6);
  const [phase, setPhase] = useState<Phase>(() => (invitedPin ? 'lobby' : 'start'));
  const [mode, setMode] = useState<Mode>('ai');
  const [level, setLevel] = useState(1);
  const [duoLevel, setDuoLevel] = useState(2);
  const [name, setName] = useState(defaultPlayerName);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [saved, setSaved] = useState(loadSaved);
  const [scores, setScores] = useState<Scores>([0, 0]);
  const [mistakes, setMistakes] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION);
  const [round, setRound] = useState(0);
  const [seed, setSeed] = useState(1);
  const [winner, setWinner] = useState<0 | 1 | 'draw' | null>(null);
  const scoresRef = useRef<Scores>([0, 0]);

  const begin = (m: Mode, lvl: number, roundSeed: number) => {
    scoresRef.current = [0, 0];
    setScores([0, 0]);
    setMode(m); setLevel(lvl); setSeed(roundSeed);
    setMistakes(0); setTimeLeft(DURATION); setWinner(null);
    setRound(r => r + 1);
    if (m !== 'local') markGameStart(GAME_ID);
    gameSound.playStart();
    setPhase('playing');
  };
  const start = (m: Mode, lvl: number) => {
    if (!name.trim()) { toast.error('Ismingizni kiriting'); return; }
    begin(m, lvl, Math.floor(Math.random() * 2 ** 31));
  };

  // ─── Onlayn: g'olibni server aniqlaydi ───
  const beginRef = useRef(begin);
  beginRef.current = begin;
  const duel = useRaceDuel(GAME_ID, {
    onStart: (_rng, _deck, st) => beginRef.current('online', levelOf(st.level).level, st.seed),
    onRoundOver: () => setPhase('over'),
    onRestoreWaiting: () => setPhase('lobby'),
  });
  const room = duel.room;
  const myName = name.trim() || room.me?.name || 'Siz';
  const names: [string, string] = mode === 'local' ? ['1-jamoa', '2-jamoa'] : [myName, mode === 'online' ? duel.opponentName : 'Kompyuter'];
  const shown: Scores = mode === 'online' ? [duel.finalMine ?? scores[0], duel.oppScore] : scores;
  // Yangi massiv har renderda yaratilmasin: sahna faqat ball o'zgarganda tortadi
  const stageScores = useRef<Scores>(shown);
  if (stageScores.current[0] !== shown[0] || stageScores.current[1] !== shown[1]) stageScores.current = shown;
  const pulledOut = Math.abs(shown[0] - shown[1]) >= WIN_LEAD;

  // Onlayn natija: ikkala ball ma'lum bo'lgach yoki raqib chiqib ketgach
  const result = mode !== 'online' ? winner
    : phase !== 'over' ? null
      : duel.oppDone ? outcome(shown, true) : duel.closed === 'left' ? 0 : null;

  const finish = useCallback((w: 0 | 1 | 'draw') => {
    setWinner(w);
    setPhase('over');
  }, []);

  const score = (side: 0 | 1) => {
    const [l, r] = scoresRef.current;
    const next: Scores = side === 0 ? [l + 1, r] : [l, r + 1];
    scoresRef.current = next;
    setScores(next);
    if (mode === 'online') { room.sendProgress(next[0]); return; }
    const w = outcome(next, false);
    if (w !== null) finish(w);
  };
  const scoreRef = useRef(score);
  scoreRef.current = score;

  const answer = (side: 0 | 1, ok: boolean) => {
    if (phase !== 'playing') return;
    if (mode !== 'local') recordGameAnswer({ gameId: GAME_ID, isCorrect: ok, subject: 'Matematika', topic: levelOf(level).name });
    if (ok) { gameSound.playCorrect(); score(side); } else { gameSound.playWrong(); setMistakes(m => m + 1); }
  };

  // 3D sahna fayli boshlash oynasidayoq yuklanadi: o'yin boshlanganda kutilmaydi
  useEffect(() => { void import('../../games/tug/scene').catch(() => {}); }, []);

  // Vaqt
  useEffect(() => {
    if (phase !== 'playing') return;
    const end = Date.now() + DURATION * 1000;
    const t = setInterval(() => setTimeLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(t);
  }, [phase, round]);
  useEffect(() => {
    if (phase !== 'playing') return;
    if (timeLeft > 0) { if (timeLeft <= 10) gameSound.playTick(timeLeft <= 3); return; }
    if (mode === 'online') { room.sendProgress(scoresRef.current[0], true); setPhase('over'); }
    else finish(outcome(scoresRef.current, true) ?? 'draw');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, phase]);

  // Kompyuter raqib
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'ai') return;
    let t: ReturnType<typeof setTimeout>;
    const think = () => {
      t = setTimeout(() => {
        if (Math.random() < levelOf(level).botAccuracy) scoreRef.current(1);
        think();
      }, botDelay(level, Math.random));
    };
    think();
    return () => clearTimeout(t);
  }, [phase, mode, level, round]);

  // Raqib chiqib ketsa kutib o'tirmaymiz
  useEffect(() => {
    if (room.status === 'closed' && mode === 'online' && phase === 'playing') { toast(room.error || 'Xona yopildi'); setPhase('over'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.status]);

  // Natija: ovoz, yulduz va yo'l bosqichi (bir marta)
  const stars = starsFor(result === 0, mistakes);
  useEffect(() => {
    if (result === null) return;
    const won = result === 0 || (mode === 'local' && result === 1);
    if (won) {
      gameSound.playVictory();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti({ particleCount: 130, spread: 85, origin: { y: 0.4 } });
    } else gameSound.playGameOver();
    if (mode !== 'ai') return;
    if (won) {
      setSaved(p => {
        const next = { unlocked: Math.max(p.unlocked, Math.min(LEVELS.length, level + 1)), stars: { ...p.stars, [level]: Math.max(p.stars[level] || 0, stars) } };
        try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* yopiq */ }
        return next;
      });
    }
    // Yo'l oynasi g'oliblar quvonchini to'sib qo'ymasin
    const t = setTimeout(() => finishStage(GAME_ID, stars), 1800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, round]);

  const exitOnline = () => {
    duel.exit();
    if (invitedPin) setParams({}, { replace: true });
    setMode('ai');
    setPhase('start');
  };
  const toggleMute = () => setMuted(gameSound.toggleMute());

  if (phase === 'start' || phase === 'lobby') {
    return (
      <GameScreen gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        {phase === 'start' ? (
          <StartPanel gameId={GAME_ID} name={name} onName={setName}
            intro={`Har to'g'ri javob arqonni o'zingiz tomonga bir qadam tortadi. ${WIN_LEAD} qadam oldinga chiqqan yutadi.`}>
            <fieldset className="mt-6 rounded-2xl bg-paper p-4">
              <legend className="sr-only">Ikki kishi o'ynash</legend>
              <p className="text-sm font-semibold" aria-hidden="true">Ikki kishi o'ynash</p>
              <label className="mt-2 block text-sm text-muted">Misollar
                <select value={duoLevel} onChange={e => setDuoLevel(Number(e.target.value))}
                  className="mt-1 h-12 w-full rounded-xl border-2 border-line bg-white px-3 text-base font-semibold text-graphite outline-none focus:border-ink">
                  {LEVELS.map(l => <option key={l.level} value={l.level}>{l.name}</option>)}
                </select>
              </label>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <PressButton size="md" disabled={!name.trim()} onClick={() => start('local', duoLevel)}><Smartphone className="h-5 w-5" aria-hidden="true" />Bitta ekranda</PressButton>
                <PressButton size="md" variant="quiet" disabled={!name.trim()} onClick={() => setPhase('lobby')}><Users className="h-5 w-5" aria-hidden="true" />Onlayn</PressButton>
              </div>
            </fieldset>
            <p className="mt-6 font-display text-lg font-semibold">Kompyuterga qarshi</p>
            <div className="-mt-3">
              <LevelList gameId={GAME_ID} levels={LEVELS} unlocked={saved.unlocked} stars={saved.stars} disabled={!name.trim()} onPlay={l => start('ai', l)} />
            </div>
          </StartPanel>
        ) : (
          <TwoPlayerLobby gameId={GAME_ID} room={room} invitedPin={invitedPin} playerName={name} onNameChange={setName}
            onCreate={() => room.create(name.trim(), undefined, duoLevel)} onJoin={pin => room.join(pin, name.trim())} onBack={exitOnline}
            note={invitedPin ? undefined : `Misollar: ${levelOf(duoLevel).name}. Ikkalangizga bir xil misollar chiqadi.`} />
        )}
        <RoomOverlay room={room} myName={myName} inGame={false} />
      </GameScreen>
    );
  }

  const keyBase = `${round}-${level}`;
  return (
    <div className="flex min-h-[100dvh] flex-col font-sans text-graphite" style={PAPER}>
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        {phase === 'playing' && <HeaderStat icon={<Timer className="h-4 w-4" aria-hidden="true" />} tone={timeLeft <= 10 ? 'warn' : 'default'}>{timeLeft} s</HeaderStat>}
      </GameHeader>
      <TugStage scores={stageScores.current} names={names} result={result} round={round} />

      <main className={`mx-auto flex w-full flex-1 flex-col items-center px-3 pb-6 pt-4 sm:px-4 ${mode === 'local' ? 'max-w-5xl' : 'max-w-xl'}`}>
        {phase === 'playing' && (mode === 'local' ? (
          <div className="grid w-full grid-cols-2 gap-2 sm:gap-6">
            <AnswerSide key={`l${keyBase}`} shared level={level} seed={seed} {...LEFT} keys={['1', '2', '3', '4']} label="1-jamoa misoli" onAnswer={ok => answer(0, ok)} />
            <AnswerSide key={`r${keyBase}`} shared level={level} seed={seed} {...RIGHT} keys={['7', '8', '9', '0']} label="2-jamoa misoli" onAnswer={ok => answer(1, ok)} />
          </div>
        ) : (
          <AnswerSide key={keyBase} level={level} seed={seed} {...LEFT} keys={['1', '2', '3', '4']} disabled={pulledOut} label="Misol" onAnswer={ok => answer(0, ok)} />
        ))}

        {phase === 'over' && mode === 'online' && (
          <DuelResult me={myName} myScore={shown[0]} opp={duel.opponentName} oppScore={shown[1]} oppDone={duel.oppDone} oppOnline={duel.opponentOnline}
            closed={duel.closed} rematch={duel.rematch} onRematch={duel.askRematch} onExit={exitOnline} />
        )}
        {phase === 'over' && mode === 'local' && (
          <ResultPanel gameId={GAME_ID} passed title={result === 'draw' ? 'Durang' : `${names[result === 1 ? 1 : 0]} yutdi`}
            text={result === 'draw' ? "Kuchlar teng keldi. Yana bir bor tortib ko'ring." : `Hisob ${scores[0]}:${scores[1]}.`}
            primary={{ label: "Yana o'ynash", onClick: () => start('local', level) }} secondary={{ label: 'Bosh menyu', onClick: () => setPhase('start') }} />
        )}
        {phase === 'over' && mode === 'ai' && (
          <ResultPanel gameId={GAME_ID} passed={result === 0} stars={stars}
            title={result === 0 ? 'Siz yutdingiz' : result === 'draw' ? 'Durang' : 'Kompyuter yutdi'}
            text={result === 0 ? `Hisob ${scores[0]}:${scores[1]}, ${mistakes} ta xato.` : `Hisob ${scores[0]}:${scores[1]}. Yana bir urinib ko'ring.`}
            primary={result === 0 && level < LEVELS.length ? { label: 'Keyingi bosqich', onClick: () => start('ai', level + 1) }
              : result === 0 ? { label: "O'yinlarga qaytish", onClick: () => navigate('/games') } : { label: 'Qayta urinish', onClick: () => start('ai', level) }}
            secondary={{ label: 'Bosqichlar', onClick: () => setPhase('start') }} />
        )}
      </main>
      <RoomOverlay room={room} myName={myName} inGame={phase === 'playing'} />
    </div>
  );
}
