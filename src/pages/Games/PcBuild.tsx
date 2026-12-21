import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, RotateCcw, Power, Check } from 'lucide-react';
import GameHeader from '../../components/games/ui/GameHeader';
import { Button, Field } from '../../components/ui';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { recordGameAnswer, markGameStart, defaultPlayerName } from '../../lib/gameClass';
import { ACTION_POINTS, MAX_POINTS, SLOT_NAMES, STEPS, nameOptions, starsFor, type PartId, type SlotId } from '../../games/pc/engine';
import { webglAvailable } from '../../games/penalty/geometry';
import type { PcScene } from '../../games/pc/scene';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'pc-build';
const BEST_KEY = 'hb_pc_build_best';
const SLOTS = Object.keys(SLOT_NAMES) as SlotId[];
const BOOT_LINES = [
  'HB-BIOS v2.6',
  'Protsessor: HB Core 8, 3.6 GHz ...... OK',
  'Sovutish: ventilyator 1200 ayl/min .. OK',
  'Operativ xotira: 2 x 8 GB ........... OK',
  'SSD: 512 GB NVMe .................... OK',
  'Videokarta: PCI Express x16 ......... OK',
  'Kompyuter tayyor. Tizim yuklanmoqda...',
];

type Phase = 'start' | 'moving' | 'identify' | 'place' | 'power' | 'booting' | 'finished';
const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function PcBuild() {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<PcScene | null>(null);
  const [has3d] = useState(webglAvailable);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [anchors, setAnchors] = useState<Record<SlotId, { x: number; y: number }> | null>(null);

  const [phase, setPhase] = useState<Phase>('start');
  const [name, setName] = useState(defaultPlayerName);
  const [index, setIndex] = useState(0);
  const [options, setOptions] = useState<string[]>([]);
  const [wrongName, setWrongName] = useState<string | null>(null);
  const [wrongSlot, setWrongSlot] = useState<SlotId | null>(null);
  const [firstTry, setFirstTry] = useState(true);
  const [mistakes, setMistakes] = useState(0);
  const [points, setPoints] = useState(0);
  const [fact, setFact] = useState<string | null>(null);
  const [installed, setInstalled] = useState<Set<PartId>>(new Set());
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);

  const step = STEPS[index];

  useEffect(() => {
    if (!has3d || !canvasRef.current) return;
    let alive = true;
    import('../../games/pc/scene').then(({ PcScene }) => {
      if (!alive || !canvasRef.current) return;
      sceneRef.current = new PcScene(canvasRef.current, { reducedMotion: prefersReducedMotion() });
      measure();
    });
    return () => { alive = false; sceneRef.current?.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has3d]);

  const measure = useCallback(() => {
    const el = stageRef.current, sc = sceneRef.current;
    if (!el || !sc) return;
    const { width, height } = el.getBoundingClientRect();
    sc.resize(width, height);
    setAnchors(sc.slotAnchors());
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [measure]);

  /** Navbatdagi qismni ko'rsatish va tanish savoli */
  const showStep = useCallback(async (i: number) => {
    setIndex(i);
    setOptions(nameOptions(STEPS[i]));
    setWrongName(null); setWrongSlot(null); setFirstTry(true); setFact(null);
    setPhase('moving');
    await sceneRef.current?.present(STEPS[i].id);
    setPhase('identify');
  }, []);

  const start = () => {
    if (!name.trim()) return;
    sceneRef.current?.reset();
    setMistakes(0); setPoints(0); setInstalled(new Set());
    markGameStart(GAME_ID);
    gameSound.playStart();
    void showStep(0);
  };

  const chooseName = (opt: string) => {
    if (phase !== 'identify') return;
    const ok = opt === step.name;
    recordGameAnswer({ gameId: GAME_ID, isCorrect: ok, contentId: `${step.id}-name`, subject: 'Informatika', topic: 'Kompyuter qurilmalari' });
    if (!ok) {
      setWrongName(opt); setFirstTry(false); setMistakes(m => m + 1);
      gameSound.playWrong();
      sceneRef.current?.shake(step.id);
      return;
    }
    if (firstTry) setPoints(p => p + ACTION_POINTS);
    gameSound.playCorrect();
    setWrongName(null); setFirstTry(true);
    sceneRef.current?.hold(step.id);
    setPhase('place');
  };

  const chooseSlot = async (slot: SlotId) => {
    if (phase !== 'place') return;
    const ok = slot === step.slot;
    recordGameAnswer({ gameId: GAME_ID, isCorrect: ok, contentId: `${step.id}-slot`, subject: 'Informatika', topic: "Ona plata ulagichlari" });
    if (!ok) {
      setWrongSlot(slot); setFirstTry(false); setMistakes(m => m + 1);
      gameSound.playWrong();
      sceneRef.current?.shake(step.id);
      return;
    }
    if (firstTry) setPoints(p => p + ACTION_POINTS);
    gameSound.playMove();
    setWrongSlot(null);
    setPhase('moving');
    await sceneRef.current?.install(step.id);
    gameSound.playCorrect();
    setInstalled(s => new Set(s).add(step.id));
    setFact(step.fact);
    setPhase(index + 1 >= STEPS.length ? 'power' : 'moving');
  };

  const nextPart = () => { if (index + 1 < STEPS.length) void showStep(index + 1); };

  const powerOn = async () => {
    if (phase !== 'power') return;
    setPhase('booting');
    gameSound.playCombo(3);
    await sceneRef.current?.boot(BOOT_LINES);
    if (!sceneRef.current) await new Promise(r => setTimeout(r, 400));
    setPhase('finished');
  };

  useEffect(() => {
    if (phase !== 'finished') return;
    if (starsFor(mistakes) >= 2) gameSound.playVictory(); else gameSound.playGameOver();
    finishStage('pc-build', starsFor(mistakes));
    if (points > best) { setBest(points); localStorage.setItem(BEST_KEY, String(points)); }
    if (points > 0 && name.trim()) {
      fetch(`${API_URL}/games/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: name.trim().toUpperCase(), gameId: GAME_ID, score: points }),
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const playing = phase !== 'start' && phase !== 'finished';
  const stars = starsFor(mistakes);
  const factShown = fact && phase === 'moving' && index + 1 < STEPS.length;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#2B3138] font-sans text-graphite">
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={() => setMuted(gameSound.toggleMute())} />

      <div ref={stageRef} className="relative flex-1 overflow-hidden">
        {has3d && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />}

        {/* Yig'ish bosqichlari: qismlar o'rnatilish tartibida */}
        {playing && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 sm:p-4">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <ol className="flex flex-wrap gap-1.5" aria-label="Yig'ish bosqichlari">
                {STEPS.map((s, i) => {
                  const done = installed.has(s.id);
                  return (
                    <li key={s.id} className={`rounded-control px-2 py-0.5 text-xs font-medium ${done ? 'bg-tick text-white' : i === index ? 'bg-white text-graphite' : 'bg-black/30 text-white/80'}`}>
                      {done ? s.name.split(' (')[0] : `${i + 1}-qism`}
                    </li>
                  );
                })}
              </ol>
              <p className="whitespace-nowrap rounded-control bg-black/35 px-3 py-1 text-sm font-semibold tabular-nums text-white">{points} ball</p>
            </div>
          </div>
        )}

        {/* Uyalar: o'rnatish bosqichida bosiladigan nuqtalar */}
        {phase === 'place' && anchors && (
          <div role="group" aria-label="Qismni qaysi uyaga o'rnatasiz?">
            {SLOTS.map(slot => {
              const a = anchors[slot];
              const wrong = wrongSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => void chooseSlot(slot)}
                  aria-label={SLOT_NAMES[slot]}
                  title={wrong ? SLOT_NAMES[slot] : undefined}
                  className="group absolute z-20 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  style={{ left: a.x, top: a.y }}
                >
                  <span aria-hidden="true" className={`absolute inset-1.5 rounded-full border-2 ${wrong ? 'border-pen bg-pen/40' : 'border-white bg-white/25 group-hover:bg-white/50 motion-safe:animate-pulse'}`} />
                  {wrong && <span className="absolute top-full mt-1 whitespace-nowrap rounded-control bg-pen px-2 py-0.5 text-xs font-semibold text-white">{SLOT_NAMES[slot]}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Pastki karta: savol, o'rnatish ko'rsatmasi, ma'lumot yoki yoqish */}
        {playing && (
          <div className="absolute inset-x-0 bottom-0 z-20 p-3 sm:p-4">
            <div className="mx-auto max-w-2xl rounded-card bg-white/95 p-4 shadow-lg" aria-live="polite">
              {phase === 'identify' && (
                <>
                  <h2 className="text-lg font-semibold leading-snug text-graphite">Bu qanday qism?</h2>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {options.map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => chooseName(opt)}
                        disabled={wrongName === opt}
                        className={`min-h-11 rounded-control border-2 px-3 py-2 text-left text-base font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${wrongName === opt ? 'border-pen bg-pen-soft text-pen line-through' : 'border-line bg-white text-graphite hover:border-ink'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {phase === 'place' && (
                <>
                  <p className="flex items-center gap-1.5 text-sm font-medium text-tick"><Check className="h-4 w-4" aria-hidden="true" />{step.name}</p>
                  <h2 className="mt-0.5 text-lg font-semibold leading-snug text-graphite">Endi uni ona platadagi joyiga o'rnating: to'g'ri uyani bosing.</h2>
                  {wrongSlot && <p className="mt-1 text-sm text-pen">Bu yerda: {SLOT_NAMES[wrongSlot]}. {step.name.split(' (')[0]} boshqa joyga o'rnatiladi.</p>}
                </>
              )}
              {phase === 'moving' && (factShown ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <p className="min-w-0 flex-1 text-base text-graphite">{fact}</p>
                  <Button size="md" onClick={nextPart}>Keyingi qism</Button>
                </div>
              ) : <p className="text-base text-muted">Qism joyiga ketmoqda…</p>)}
              {phase === 'power' && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-base text-graphite">{fact}</p>
                    <p className="mt-1 text-base font-semibold text-graphite">Hamma qismlar joyida. Kompyuterni yoqing.</p>
                  </div>
                  <Button size="lg" icon={<Power className="h-5 w-5" aria-hidden="true" />} onClick={() => void powerOn()}>Yoqish</Button>
                </div>
              )}
              {phase === 'booting' && <p className="text-base text-muted" role="status">Kompyuter ishga tushmoqda, monitorga qarang…</p>}
            </div>
          </div>
        )}

        {!has3d && playing && (
          <p className="absolute inset-x-4 top-1/3 text-center text-base text-white/80">Bu qurilmada 3D ko'rinish ishlamaydi. Savollarga javob berib, uyani ro'yxatdan tanlang.</p>
        )}
        {!has3d && phase === 'place' && (
          <div className="absolute inset-x-4 top-1/2 z-20 mx-auto grid max-w-md gap-2">
            {SLOTS.map(s => <Button key={s} variant="secondary" onClick={() => void chooseSlot(s)}>{SLOT_NAMES[s]}</Button>)}
          </div>
        )}

        {phase === 'start' && (
          <div className="absolute inset-0 z-30 flex items-end justify-center overflow-y-auto p-4 sm:items-center">
            <form onSubmit={e => { e.preventDefault(); start(); }} className="w-full max-w-md rounded-sheet bg-white p-5 shadow-2xl sm:p-6">
              <h1 className="text-2xl font-semibold tracking-tight text-graphite">Kompyuterni yig'ish</h1>
              <p className="mt-1 text-base text-muted">Stolda ona plata va {STEPS.length} ta qism turibdi. Har bir qismni nomi bilan taning, keyin uni platadagi to'g'ri uyaga o'rnating. Oxirida kompyuterni yoqasiz.</p>
              <div className="mt-5">
                <Field label="Ism va familiya" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ali Valiyev" required />
              </div>
              <Button type="submit" size="lg" fullWidth className="mt-6" disabled={!name.trim()}>Yig'ishni boshlash</Button>
              {best > 0 && <p className="mt-3 text-center text-sm text-muted">Eng yaxshi natijangiz: {best} ball</p>}
            </form>
          </div>
        )}

        {phase === 'finished' && (
          <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-4">
            <div className="w-full max-w-sm rounded-sheet bg-white p-6 text-center shadow-2xl" role="status">
              <div className="flex justify-center gap-1" aria-label={`${stars} yulduz`}>
                {[1, 2, 3].map(i => <Star key={i} aria-hidden="true" className={`h-8 w-8 ${i <= stars ? 'fill-amber-400 text-amber-400' : 'fill-zinc-200 text-zinc-200'}`} />)}
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-graphite">Kompyuter ishlayapti</h2>
              <p className="mt-1 text-base text-muted">{points} / {MAX_POINTS} ball, {mistakes === 0 ? 'birorta xatosiz' : `${mistakes} ta xato`}{points >= best && points > 0 ? ', yangi rekord' : ''}</p>
              <div className="mt-6 grid gap-2">
                <Button size="lg" fullWidth icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />} onClick={start}>Qaytadan yig'ish</Button>
                <Button variant="secondary" size="lg" fullWidth onClick={() => navigate('/games')}>O'yinlar ro'yxati</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
