import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Heart, Moon } from 'lucide-react';
import confetti from 'canvas-confetti';
import { GameScreen, LevelList, PAPER, Panel, ResultPanel, StartPanel, gameTheme } from '../../components/games/kit/GameKit';
import GameHeader, { HeaderStat } from '../../components/games/ui/GameHeader';
import { PressButton } from '../../components/games/journey/PressButton';
import GardenStage, { type GardenStageHandle } from '../../components/games/garden/GardenStage';
import PlotCard from '../../components/games/garden/PlotCard';
import { LEVELS, LIVES, PLANTS, POUR_RATE, WEATHER, choosePlants, explain, levelOf, makeDay, moistureAfter, problemsOf, starsFor, type Day, type PlantKind, type Plot } from '../../games/garden/engine';
import { finishStage } from '../../lib/journey';
import { defaultPlayerName, markGameStart, recordGameAnswer } from '../../lib/gameClass';
import { gameSound } from '../../utils/gameSound';

const GAME_ID = 'bogbon';
const STORAGE = 'hb_garden_stages';

/** plant — ekish; care — parvarish; wait — harakat ketmoqda; review — xato izohi */
type Phase = 'plant' | 'care' | 'wait' | 'review';
interface Saved { unlocked: number; stars: Record<number, number> }
interface Game { id: number; level: number; kinds: PlantKind[] }

const loadSaved = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    return { unlocked: Math.min(LEVELS.length, Math.max(1, Number(s?.unlocked) || 1)), stars: s?.stars || {} };
  } catch { return { unlocked: 1, stars: {} }; }
};

export default function Garden() {
  const navigate = useNavigate();
  const stage = useRef<GardenStageHandle>(null);
  const [name, setName] = useState(defaultPlayerName);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [saved, setSaved] = useState(loadSaved);
  const [game, setGame] = useState<Game | null>(null);
  const [phase, setPhase] = useState<Phase>('wait');
  const [planted, setPlanted] = useState<boolean[]>([]);
  const [day, setDay] = useState<Day | null>(null);
  /** Muvaffaqiyatli o'tgan kunlar soni */
  const [grown, setGrown] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [reasons, setReasons] = useState<{ name: string; text: string }[]>([]);
  const [caption, setCaption] = useState('');
  const [result, setResult] = useState<'won' | 'lost' | null>(null);
  /** Eskirgan harakat natijasi yangi o'yinga ta'sir qilmasin */
  const token = useRef(0);
  const pouring = useRef<number | null>(null);

  const cfg = game ? levelOf(game.level) : LEVELS[0];
  const toggleMute = () => setMuted(gameSound.toggleMute());

  const start = (level: number) => {
    token.current++;
    const kinds = choosePlants(level, Math.random);
    setGame({ id: Date.now(), level, kinds });
    setPlanted(kinds.map(() => false)); setDay(null); setGrown(0); setMistakes(0); setReasons([]); setResult(null);
    setPhase('plant');
    setCaption(kinds.length > 1 ? "Har bir yashikka o'simlik eking" : "Yashikka urug' eking");
    markGameStart(GAME_ID);
    gameSound.playStart();
  };
  const toMenu = () => { token.current++; setGame(null); setResult(null); };

  // 3D sahna fayli boshlash oynasidayoq yuklanadi
  useEffect(() => { void import('../../games/garden/scene').catch(() => {}); }, []);
  useEffect(() => { if (game) void stage.current?.setup(game.kinds); }, [game]);

  const newDay = (g: Game, prev?: Day) => {
    const d = makeDay(g.level, g.kinds, Math.random, prev?.weather);
    setDay(d); setPhase('care');
    setCaption(d.weather === 'quyosh' && !levelOf(g.level).shade || d.weather === 'bulut' ? "Suvni yashil oraliqqacha quying" : WEATHER[d.weather].hint);
    void stage.current?.day(d);
  };

  const plantSeed = (i: number) => {
    if (!game || phase !== 'plant' || planted[i]) return;
    const next = planted.map((p, k) => p || k === i);
    setPlanted(next);
    gameSound.playMove();
    const t = token.current, all = next.every(Boolean);
    void stage.current?.plant(i).then(() => { if (all && token.current === t) newDay(game); });
  };

  // ── Suv quyish: bosib turilganda namlik uzluksiz ko'tariladi ──

  const setPlot = useCallback((i: number, change: (p: Plot) => Plot) => setDay(d => d && ({ ...d, plots: d.plots.map((p, k) => (k === i ? change(p) : p)) })), []);
  const stopPour = useCallback(() => { if (pouring.current === null) return; pouring.current = null; stage.current?.pour(null); }, []);
  const startPour = (i: number) => {
    if (phase !== 'care' || pouring.current !== null) return;
    pouring.current = i;
    stage.current?.pour(i);
    let last = performance.now(), tick = 0;
    const step = (now: number) => {
      if (pouring.current !== i) return;
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now; tick += dt;
      if (tick > 0.16) { tick = 0; gameSound.playKey(); }
      setPlot(i, p => ({ ...p, moisture: Math.min(100, p.moisture + POUR_RATE * dt) }));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  useEffect(() => { if (phase !== 'care') stopPour(); }, [phase, stopPour]);
  useEffect(() => {
    window.addEventListener('blur', stopPour);
    return () => { window.removeEventListener('blur', stopPour); pouring.current = null; };
  }, [stopPour]);
  useEffect(() => { if (phase === 'care') day?.plots.forEach((p, i) => { if (pouring.current === i) stage.current?.moisture(i, p.moisture); }); }, [day, phase]);

  const hold = (i: number) => { if (phase === 'plant') plantSeed(i); else startPour(i); };
  const sip = (i: number) => {
    if (phase !== 'care' || !day) return;
    const v = Math.min(100, day.plots[i].moisture + 6);
    setPlot(i, p => ({ ...p, moisture: v }));
    stage.current?.moisture(i, v);
  };
  const shade = (i: number) => {
    if (phase !== 'care' || !day) return;
    const on = !day.plots[i].shade;
    setPlot(i, p => ({ ...p, shade: on }));
    stage.current?.shade(i, on);
    gameSound.playFlip();
  };
  const weed = (i: number) => {
    if (phase !== 'care' || !day?.plots[i].weeds) return;
    setPlot(i, p => ({ ...p, weeds: Math.max(0, p.weeds - 1) }));
    stage.current?.weed(i);
    gameSound.playMove();
  };

  const record = (isCorrect: boolean) => game && recordGameAnswer({ gameId: GAME_ID, isCorrect, subject: 'Biologiya', topic: "O'simlik parvarishi" });
  const lose = (n: number) => { setMistakes(n); gameSound.playWrong(); if (n < LIVES) return false; token.current++; setPhase('wait'); setResult('lost'); return true; };

  const bug = (i: number) => {
    const b = day?.plots[i].bug;
    if (phase !== 'care' || !b) return;
    setPlot(i, p => ({ ...p, bug: null }));
    stage.current?.bug(i);
    if (b === 'qurt') { gameSound.playMove(); return; }
    // Foydali hasharotni haydash — xato
    record(false);
    const text = 'Xonqizi foydali: u shira bitlarini yeydi';
    setCaption(text);
    setReasons([{ name: 'Xonqizi', text: "foydali hasharot, u shira bitlarini yeydi" }]);
    lose(mistakes + 1);
  };

  const finishDay = async () => {
    if (!game || !day || phase !== 'care') return;
    stopPour();
    const t = token.current;
    const problems = game.kinds.map((k, i) => problemsOf(k, day.plots[i], day.weather));
    const bad = problems.map(p => p.length > 0), ok = !bad.includes(true);
    problems.forEach(p => record(p.length === 0));
    setPhase('wait');
    setCaption(day.weather === 'yomgir' ? "Yomg'ir yog'yapti…" : "Kun o'tyapti…");
    const next = grown + 1;
    await stage.current?.pass(day.weather, day.plots.map(p => moistureAfter(p.moisture, p.shade, day.weather)), bad, next / cfg.days);
    if (token.current !== t) return;
    if (ok) {
      gameSound.playCorrect();
      setGrown(next);
      if (next < cfg.days) { newDay(game, day); return; }
      setCaption(game.kinds.includes('paporotnik') ? "Bog'ingiz yashnab ketdi!" : "Bog'ingiz gulladi!");
      setPhase('wait');
      setTimeout(() => { if (token.current === t) setResult('won'); }, 900);
      return;
    }
    setReasons(problems.flatMap((p, i) => p.map(x => ({ name: PLANTS[game.kinds[i]].name, text: explain(x, day.weather) }))));
    setCaption("O'simlik so'lib qoldi");
    if (!lose(mistakes + 1)) setPhase('review');
  };

  const stars = starsFor(mistakes);
  useEffect(() => {
    if (!result || !game) return;
    if (result === 'won') {
      gameSound.playVictory();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) confetti({ particleCount: 130, spread: 85, origin: { y: 0.4 } });
      setSaved(p => {
        const next = { unlocked: Math.max(p.unlocked, Math.min(LEVELS.length, game.level + 1)), stars: { ...p.stars, [game.level]: Math.max(p.stars[game.level] || 0, stars) } };
        try { localStorage.setItem(STORAGE, JSON.stringify(next)); } catch { /* yopiq */ }
        return next;
      });
    } else gameSound.playGameOver();
    const t = setTimeout(() => finishStage(GAME_ID, result === 'won' ? stars : 0), 1200);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  if (!game) {
    return (
      <GameScreen gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        <StartPanel gameId={GAME_ID} name={name} onName={setName}
          intro="Urug' eking va uni gullaguncha parvarish qiling. Suvni bosib turib quying: yashil oraliqda to'xtating. Vaqt cheklanmagan.">
          <LevelList gameId={GAME_ID} levels={LEVELS} unlocked={saved.unlocked} stars={saved.stars} disabled={!name.trim()} onPlay={start} />
        </StartPanel>
      </GameScreen>
    );
  }

  const lives = Math.max(0, LIVES - mistakes);
  const theme = gameTheme(GAME_ID);
  const empty: Plot = { moisture: 0, shade: false, weeds: 0, bug: null };
  const reasonList = (
    <ul className="space-y-1.5 text-left text-base">
      {reasons.map((r, i) => <li key={i}><span className="font-semibold">{r.name}:</span> {r.text}.</li>)}
    </ul>
  );
  return (
    <div className="flex min-h-[100dvh] flex-col font-sans text-graphite" style={PAPER}>
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={toggleMute}>
        <HeaderStat icon={<CalendarDays className="h-4 w-4" aria-hidden="true" />}><span aria-label={`${Math.min(cfg.days, grown + 1)}-kun, ${cfg.days} tadan`}>{Math.min(cfg.days, grown + 1)}/{cfg.days}</span></HeaderStat>
        <HeaderStat tone={lives <= 1 ? 'warn' : 'default'} icon={<Heart className="h-4 w-4 fill-pen text-pen" aria-hidden="true" />}><span aria-label={`${lives} ta jon qoldi`}>{lives}</span></HeaderStat>
      </GameHeader>
      <GardenStage ref={stage} caption={caption} kinds={game.kinds} growth={planted.every(Boolean) ? Math.max(0.1, grown / cfg.days) : 0} weather={day && !result ? day.weather : null}
        onHold={hold} onRelease={stopPour} onWeed={weed} onBug={bug} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-2 pb-4 pt-3 sm:px-4 sm:pt-4">
        {result ? (
          <ResultPanel gameId={GAME_ID} passed={result === 'won'} stars={result === 'won' ? stars : 0}
            title={result === 'won' ? "Bog' yashnadi" : "Bog' qurib qoldi"}
            text={result === 'won' ? `${cfg.days} kunda ${mistakes} ta xato.` : undefined}
            primary={result === 'lost' ? { label: 'Qayta urinish', onClick: () => start(game.level) }
              : game.level < LEVELS.length ? { label: 'Keyingi bosqich', onClick: () => start(game.level + 1) } : { label: "O'yinlarga qaytish", onClick: () => navigate('/games') }}
            secondary={{ label: 'Bosqichlar', onClick: toMenu }}>
            <div className="mt-4 rounded-2xl bg-paper p-4">
              {result === 'lost' ? reasonList : <ul className="space-y-2 text-left text-base">{game.kinds.map(k => <li key={k}>{PLANTS[k].fact}</li>)}</ul>}
            </div>
          </ResultPanel>
        ) : phase === 'review' ? (
          <Panel className="max-w-md p-5">
            <h2 className="font-display text-xl font-semibold">Nega so'lidi?</h2>
            <div className="mt-3">{reasonList}</div>
            <PressButton className="mt-5" color={theme.color} lip={theme.lip} onClick={() => newDay(game, day ?? undefined)}>Yana parvarish qilish</PressButton>
          </Panel>
        ) : (
          <>
            <div className="flex w-full items-start justify-center gap-2 sm:gap-4">
              {game.kinds.map((k, i) => (
                <PlotCard key={k} kind={k} plot={day?.plots[i] ?? empty} weather={day?.weather ?? 'quyosh'} phase={!day ? 'plant' : phase === 'care' ? 'care' : 'wait'} planted={!!planted[i]}
                  canShade={!!cfg.shade} forecast={!!cfg.forecast}
                  onPlant={() => plantSeed(i)} onPourStart={() => startPour(i)} onPourEnd={() => { if (pouring.current === i) stopPour(); }} onSip={() => sip(i)} onShade={() => shade(i)} onWeed={() => weed(i)} onBug={() => bug(i)} />
              ))}
            </div>
            {day && (
              <div className="sticky bottom-0 z-10 mt-auto w-full max-w-md pb-3 pt-3">
                <PressButton color={theme.color} lip={theme.lip} disabled={phase !== 'care'} onClick={finishDay}><Moon className="h-5 w-5" aria-hidden="true" />Kunni yakunlash</PressButton>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
