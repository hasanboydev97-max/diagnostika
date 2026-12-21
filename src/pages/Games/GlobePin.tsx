import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, RotateCcw, Plus, Minus, MapPin } from 'lucide-react';
import GameHeader from '../../components/games/ui/GameHeader';
import { Button, Field } from '../../components/ui';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { recordGameAnswer, markGameStart, defaultPlayerName } from '../../lib/gameClass';
import {
  ROUND_SECONDS, distanceKm, formatKm, makeRound, pointsFor, starsFor, verdict,
  type GlobeTopic, type Level, type Place,
} from '../../games/globe/engine';
import { drawMap, latLonToPixel, loadTopology, pixelToLatLon } from '../../games/globe/map';
import { webglAvailable } from '../../games/penalty/geometry';
import type { GlobeScene, LatLon } from '../../games/globe/scene';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'globe-pin';
const BEST_KEY = 'hb_globe_pin_best';

const TOPICS: { id: GlobeTopic; label: string }[] = [
  { id: 'capitals', label: 'Poytaxtlar' },
  { id: 'nature', label: 'Tabiat obyektlari' },
  { id: 'mixed', label: 'Aralash' },
];
const LEVELS: { id: Level; label: string }[] = [
  { id: 1, label: 'Taniqli' },
  { id: 2, label: "O'rtacha" },
  { id: 3, label: 'Qiyin' },
];

type Phase = 'start' | 'aim' | 'reveal' | 'finished';
interface RoundResult { place: Place; km: number | null; points: number }

const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Natija nuqtasi rangi: masofaga qarab */
const tone = (km: number | null) => (km === null ? 'bg-pen' : km <= 500 ? 'bg-tick' : km <= 1500 ? 'bg-amber-400' : 'bg-pen');

export default function GlobePin() {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<GlobeScene | null>(null);
  const [has3d] = useState(webglAvailable);
  const [mapUrl, setMapUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [muted, setMuted] = useState(gameSound.getMuted());
  const [stageFocus, setStageFocus] = useState(false);

  const [phase, setPhase] = useState<Phase>('start');
  const [name, setName] = useState(defaultPlayerName);
  const [topic, setTopic] = useState<GlobeTopic>('capitals');
  const [level, setLevel] = useState<Level>(1);
  const [round, setRound] = useState<Place[]>([]);
  const [index, setIndex] = useState(0);
  const [guess, setGuess] = useState<LatLon | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);
  const topRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [insets, setInsetsState] = useState({ top: 0, bottom: 0 });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const lock = useRef(false);

  const place = round[index];
  const total = results.reduce((s, r) => s + r.points, 0);
  const last = results[results.length - 1];

  // Xarita teksturasi va 3D sahna faqat shu sahifada yuklanadi
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const topo = await loadTopology();
        const big = has3d && Math.min(window.innerWidth, window.innerHeight) > 500;
        const map = document.createElement('canvas');
        map.width = big ? 4096 : 2048; map.height = map.width / 2;
        drawMap(map, topo);
        if (!alive) return;
        if (has3d && canvasRef.current) {
          const { GlobeScene } = await import('../../games/globe/scene');
          if (!alive || !canvasRef.current) return;
          const sc = new GlobeScene(canvasRef.current, map, { reducedMotion: prefersReducedMotion() });
          sc.onPick = p => pick(p);
          sceneRef.current = sc;
          const r = stageRef.current?.getBoundingClientRect();
          if (r) sc.resize(r.width, r.height);
        } else {
          setMapUrl(map.toDataURL('image/jpeg', 0.86));
        }
        setReady(true);
      } catch {
        if (alive) setLoadError(true);
      }
    })();
    return () => { alive = false; sceneRef.current?.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has3d]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); sceneRef.current?.resize(r.width, r.height); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { sceneRef.current?.setPickEnabled(phase === 'aim'); }, [phase, ready]);

  // Globus savol kartasi va pastki panel orasidagi bo'sh joyga joylashadi
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const s = stage.getBoundingClientRect();
      const t = topRef.current?.getBoundingClientRect();
      const b = bottomRef.current?.getBoundingClientRect();
      const next = { top: t ? t.bottom - s.top : 0, bottom: b ? s.bottom - b.top : 0 };
      sceneRef.current?.setInsets(next.top, next.bottom);
      setInsetsState(next);
    };
    update();
    const ro = new ResizeObserver(update);
    for (const el of [stage, topRef.current, bottomRef.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [phase, index, ready]);

  const pick = useCallback((p: LatLon) => {
    if (phaseRef.current !== 'aim') return;
    setGuess(p);
    sceneRef.current?.placeGuess(p);
    gameSound.playMove();
  }, []);

  const start = () => {
    if (!name.trim() || !ready) return;
    setRound(makeRound(topic, level));
    setIndex(0); setResults([]); setGuess(null); setTimeLeft(ROUND_SECONDS);
    lock.current = false;
    sceneRef.current?.clearMarks();
    sceneRef.current?.spinForNewRound();
    markGameStart(GAME_ID);
    gameSound.playStart();
    setPhase('aim');
  };

  const confirm = useCallback(async (g: LatLon | null) => {
    if (lock.current || phaseRef.current !== 'aim' || !place) return;
    lock.current = true;
    setPhase('reveal');
    const km = g ? distanceKm(g, place) : null;
    const pts = pointsFor(km);
    recordGameAnswer({ gameId: GAME_ID, isCorrect: km !== null && km <= 500, contentId: place.id, subject: 'Geografiya', topic: place.kind === 'capital' ? 'Poytaxtlar' : 'Tabiat obyektlari' });
    setResults(r => [...r, { place, km, points: pts }]);
    if (pts >= 700) gameSound.playCorrect(); else if (pts >= 250) gameSound.playMove(); else gameSound.playWrong();
    await sceneRef.current?.reveal(g, place);
  }, [place]);

  const next = () => {
    if (index + 1 >= round.length) { setPhase('finished'); return; }
    sceneRef.current?.clearMarks();
    sceneRef.current?.spinForNewRound();
    setIndex(i => i + 1);
    setGuess(null);
    setTimeLeft(ROUND_SECONDS);
    lock.current = false;
    setPhase('aim');
  };

  // Vaqt: tugasa, pin bo'lsa o'sha hisoblanadi
  useEffect(() => {
    if (phase !== 'aim') return;
    const t = setInterval(() => setTimeLeft(s => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase, index]);
  useEffect(() => {
    if (phase !== 'aim') return;
    if (timeLeft <= 5 && timeLeft > 0) gameSound.playTick(timeLeft <= 3);
    if (timeLeft <= 0) void confirm(guess);
  }, [timeLeft, phase, confirm, guess]);

  // Yakun: rekord va reyting
  useEffect(() => {
    if (phase !== 'finished') return;
    if (starsFor(total) >= 2) gameSound.playVictory(); else gameSound.playGameOver();
    finishStage('globe-pin', starsFor(total));
    if (total > best) { setBest(total); localStorage.setItem(BEST_KEY, String(total)); }
    if (total > 0 && name.trim()) {
      fetch(`${API_URL}/games/score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: name.trim().toUpperCase(), gameId: GAME_ID, score: total }),
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** Klaviatura: strelkalar — aylantirish, +/− — yaqinlashtirish, Enter — markazga pin */
  const onStageKey = (e: React.KeyboardEvent) => {
    const sc = sceneRef.current;
    if (!sc) return;
    const step = 0.22;
    const map: Record<string, () => void> = {
      ArrowLeft: () => sc.nudge(step, 0), ArrowRight: () => sc.nudge(-step, 0),
      ArrowUp: () => sc.nudge(0, -step), ArrowDown: () => sc.nudge(0, step),
      '+': () => sc.zoomBy(0.8), '=': () => sc.zoomBy(0.8), '-': () => sc.zoomBy(1.25),
      Enter: () => { const p = sc.pickCenter(); if (p) pick(p); },
      ' ': () => { const p = sc.pickCenter(); if (p) pick(p); },
    };
    if (map[e.key]) { e.preventDefault(); map[e.key](); }
  };

  const stars = starsFor(total);
  const playing = phase === 'aim' || phase === 'reveal';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#1F2B29] font-sans text-graphite">
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={() => setMuted(gameSound.toggleMute())} />

      <div ref={stageRef} className="relative flex-1 overflow-hidden">
        {has3d ? (
          <div
            tabIndex={playing ? 0 : -1}
            role="application"
            aria-label="Globus. Strelkalar bilan aylantiring, plyus va minus bilan yaqinlashtiring, Enter bilan markazga pin qo'ying."
            onKeyDown={onStageKey}
            onFocus={e => setStageFocus(e.currentTarget.matches(':focus-visible'))}
            onBlur={() => setStageFocus(false)}
            className="absolute inset-0 outline-none"
          >
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-grab" />
            {stageFocus && playing && (
              <div aria-hidden="true" className="pointer-events-none absolute left-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2" style={{ top: `calc(${insets.top}px + (100% - ${insets.top + insets.bottom}px) / 2)` }}>
                <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/90" />
                <div className="absolute left-0 top-1/2 h-0.5 w-full -translate-y-1/2 bg-white/90" />
              </div>
            )}
          </div>
        ) : (
          mapUrl && <FlatMap url={mapUrl} guess={guess} answer={phase === 'reveal' ? place : null} onPick={pick} />
        )}

        {!ready && !loadError && (
          <p className="absolute inset-x-0 top-1/2 text-center text-base text-white/80" role="status">Globus tayyorlanmoqda…</p>
        )}
        {loadError && (
          <p className="absolute inset-x-4 top-1/2 text-center text-base text-white" role="alert">Xarita yuklanmadi. Internetni tekshirib, sahifani yangilang.</p>
        )}

        {/* Savol kartasi */}
        {playing && place && (
          <div ref={topRef} className="pointer-events-none absolute inset-x-0 top-0 z-10 p-3 sm:p-4">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <ol className="flex gap-1.5" aria-label={`${round.length} ta joydan ${index + 1}-joy`}>
                {round.map((_, i) => (
                  <li key={i} className={`h-2.5 w-2.5 rounded-full border sm:h-3 sm:w-3 ${results[i] ? `border-transparent ${tone(results[i].km)}` : i === index ? 'border-white bg-white/70' : 'border-white/60'}`} />
                ))}
              </ol>
              <p className="whitespace-nowrap rounded-control bg-black/35 px-3 py-1 text-sm font-semibold tabular-nums text-white">{total} ball</p>
            </div>
            <div className="mx-auto mt-3 max-w-xl rounded-card bg-[#FBF6EA]/95 px-4 py-3 shadow-lg" aria-live="polite">
              <p className="text-sm text-muted">{index + 1}-joy. Globusda toping:</p>
              <h2 className="mt-0.5 font-serif text-2xl font-semibold leading-tight tracking-normal text-graphite sm:text-3xl">{place.name}</h2>
              <p className="text-sm text-muted">{place.hint}</p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${timeLeft <= 5 ? 'bg-pen' : 'bg-ink'}`} style={{ width: `${phase === 'aim' ? (timeLeft / ROUND_SECONDS) * 100 : 0}%` }} />
              </div>
              <p className="sr-only">{phase === 'aim' ? `${timeLeft} soniya qoldi` : ''}</p>
            </div>
          </div>
        )}

        {/* Pastki panel: yaqinlashtirish va tasdiqlash / natija */}
        {playing && place && (
          <div ref={bottomRef} className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-3 sm:p-4">
            <div className="pointer-events-auto mx-auto flex max-w-xl items-end gap-2">
              {has3d && (
                <div className="flex flex-col gap-1.5">
                  <button type="button" onClick={() => sceneRef.current?.zoomBy(0.75)} aria-label="Yaqinlashtirish" className="flex h-11 w-11 items-center justify-center rounded-control bg-white/90 text-graphite shadow-md hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"><Plus className="h-5 w-5" aria-hidden="true" /></button>
                  <button type="button" onClick={() => sceneRef.current?.zoomBy(1.33)} aria-label="Uzoqlashtirish" className="flex h-11 w-11 items-center justify-center rounded-control bg-white/90 text-graphite shadow-md hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"><Minus className="h-5 w-5" aria-hidden="true" /></button>
                </div>
              )}
              {phase === 'aim' ? (
                <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-card bg-white/95 p-3 shadow-lg sm:flex-row sm:items-center">
                  <p className="min-w-0 flex-1 text-sm text-muted">
                    {guess ? 'Pin qo\'yildi. Kerak bo\'lsa boshqa joyni bosing.' : has3d ? 'Globusni suring va joyni bosib pin qo\'ying.' : 'Xaritadagi joyni bosib pin qo\'ying.'}
                  </p>
                  <Button size="md" icon={<MapPin className="h-4 w-4" aria-hidden="true" />} disabled={!guess} onClick={() => void confirm(guess)}>Pinni tasdiqlash</Button>
                </div>
              ) : last && (
                <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-card bg-white/95 p-3 shadow-lg sm:flex-row sm:items-center" role="status">
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold leading-tight text-graphite">{verdict(last.km)}</p>
                    <p className="text-sm text-muted">{last.km === null ? `${last.place.name} yashil pin bilan ko'rsatildi` : `${formatKm(last.km)} farq`}, +{last.points} ball</p>
                  </div>
                  <Button size="md" onClick={next}>{index + 1 >= round.length ? "Natijani ko'rish" : 'Keyingi joy'}</Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Boshlash */}
        {phase === 'start' && (
          <div className="absolute inset-0 z-30 flex items-end justify-center overflow-y-auto p-4 sm:items-center">
            <form onSubmit={e => { e.preventDefault(); start(); }} className="w-full max-w-md rounded-sheet bg-white p-5 shadow-2xl sm:p-6">
              <h1 className="text-2xl font-semibold tracking-tight text-graphite">Globusda toping</h1>
              <p className="mt-1 text-base text-muted">Shahar yoki tabiat obyekti nomini o'qing, globusni aylantirib, o'sha joyga pin qo'ying. Qancha yaqin bo'lsa, shuncha ko'p ball: 10 ta joy, har biriga {ROUND_SECONDS} soniya.</p>
              <div className="mt-5 space-y-4">
                <Field label="Ism va familiya" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ali Valiyev" required />
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium text-graphite">Nimalarni topamiz</legend>
                  <div className="flex flex-wrap gap-2">
                    {TOPICS.map(t => (
                      <label key={t.id} className={`cursor-pointer rounded-control border px-3 py-2 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink ${topic === t.id ? 'border-ink bg-ink text-white' : 'border-line bg-white text-graphite hover:border-muted'}`}>
                        <input type="radio" name="topic" value={t.id} checked={topic === t.id} onChange={() => setTopic(t.id)} className="sr-only" />
                        {t.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium text-graphite">Qiyinlik</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {LEVELS.map(l => (
                      <label key={l.id} className={`cursor-pointer rounded-control border px-2 py-2 text-center text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink ${level === l.id ? 'border-ink bg-ink text-white' : 'border-line bg-white text-graphite hover:border-muted'}`}>
                        <input type="radio" name="level" value={l.id} checked={level === l.id} onChange={() => setLevel(l.id)} className="sr-only" />
                        {l.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              <Button type="submit" size="lg" fullWidth className="mt-6" disabled={!name.trim() || !ready} loading={!ready && !loadError}>Boshlash</Button>
              {best > 0 && <p className="mt-3 text-center text-sm text-muted">Eng yaxshi natijangiz: {best} ball</p>}
            </form>
          </div>
        )}

        {/* Yakun */}
        {phase === 'finished' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto p-4">
            <div className="w-full max-w-md rounded-sheet bg-white p-6 shadow-2xl" role="status">
              <div className="flex justify-center gap-1" aria-label={`${stars} yulduz`}>
                {[1, 2, 3].map(i => <Star key={i} aria-hidden="true" className={`h-8 w-8 ${i <= stars ? 'fill-amber-400 text-amber-400' : 'fill-zinc-200 text-zinc-200'}`} />)}
              </div>
              <h2 className="mt-3 text-center text-2xl font-semibold tracking-tight text-graphite">{total} ball</h2>
              <p className="mt-1 text-center text-base text-muted">{results.length * 1000} balldan{total >= best && total > 0 ? ', yangi rekord' : ''}</p>
              <ul className="mt-4 divide-y divide-line text-sm">
                {results.map(r => (
                  <li key={r.place.id} className="flex items-center gap-3 py-1.5">
                    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone(r.km)}`} />
                    <span className="min-w-0 flex-1 truncate text-graphite">{r.place.name}</span>
                    <span className="tabular-nums text-muted">{r.km === null ? 'pin yo\'q' : formatKm(r.km)}</span>
                    <span className="w-12 text-right font-semibold tabular-nums text-graphite">{r.points}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 grid gap-2">
                <Button size="lg" fullWidth icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />} onClick={start}>Yana o'ynash</Button>
                <Button variant="secondary" size="lg" fullWidth onClick={() => navigate('/games')}>O'yinlar ro'yxati</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** WebGL bo'lmagan qurilmalar uchun: o'sha xarita tekis ko'rinishda */
function FlatMap({ url, guess, answer, onPick }: { url: string; guess: LatLon | null; answer: Place | null; onPick: (p: LatLon) => void }) {
  const at = (p: LatLon) => latLonToPixel(p.lat, p.lon, 100, 100);
  const g = guess && at(guess), a = answer && at(answer);
  return (
    <div className="absolute inset-0 flex items-center justify-center p-2 pt-44 pb-28">
      <div className="relative w-full max-w-5xl" style={{ aspectRatio: '2 / 1' }}>
        <img
          src={url}
          alt="Dunyo siyosiy xaritasi. Joyni bosib pin qo'ying."
          className="h-full w-full cursor-crosshair rounded-card shadow-2xl"
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect();
            onPick(pixelToLatLon(e.clientX - r.left, e.clientY - r.top, r.width, r.height));
          }}
        />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {g && a && <line x1={g.x} y1={g.y} x2={a.x} y2={a.y} stroke="#1F3A93" strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
        </svg>
        {g && <span aria-hidden="true" className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-pen shadow" style={{ left: `${g.x}%`, top: `${g.y}%` }} />}
        {a && <span aria-hidden="true" className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-tick shadow" style={{ left: `${a.x}%`, top: `${a.y}%` }} />}
      </div>
    </div>
  );
}
