import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, RotateCcw, Check, X } from 'lucide-react';
import GameHeader from '../../components/games/ui/GameHeader';
import { Button, Field } from '../../components/ui';
import { finishStage } from '../../lib/journey';
import { gameSound } from '../../utils/gameSound';
import { recordGameAnswer, markGameStart, defaultPlayerName } from '../../lib/gameClass';
import {
  CORNERS, CORNER_NAMES, KICKS, KICK_SECONDS, goalPoints, keeperDive, makeRound, starsFor,
  type Corner, type Level, type PenaltyQuestion, type Topic,
} from '../../games/penalty/engine';
import { cornerPoint, GOAL_H, GOAL_W, webglAvailable } from '../../games/penalty/geometry';
import type { PenaltyScene } from '../../games/penalty/scene';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_ID = 'penalty';
const BEST_KEY = 'hb_penalty_best';

const TOPICS: { id: Topic; label: string }[] = [
  { id: 'math', label: 'Matematika' },
  { id: 'science', label: 'Tabiiy fanlar' },
  { id: 'geography', label: 'Geografiya' },
  { id: 'history', label: 'Tarix' },
  { id: 'general', label: 'Umumiy bilim' },
];
const LEVELS: { id: Level; label: string }[] = [
  { id: 1, label: '5–6-sinf' },
  { id: 2, label: '7–8-sinf' },
  { id: 3, label: '9–11-sinf' },
];

type Phase = 'start' | 'aim' | 'kicking' | 'result' | 'finished';
type KickResult = 'goal' | 'save' | null;

const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Penalty() {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<PenaltyScene | null>(null);
  const [has3d] = useState(webglAvailable);
  const [muted, setMuted] = useState(gameSound.getMuted());

  const [phase, setPhase] = useState<Phase>('start');
  const [name, setName] = useState(defaultPlayerName);
  const [topic, setTopic] = useState<Topic>('math');
  const [level, setLevel] = useState<Level>(1);
  const [round, setRound] = useState<PenaltyQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<KickResult[]>([]);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(KICK_SECONDS);
  const [chosen, setChosen] = useState<Corner | null>(null);
  const [anchors, setAnchors] = useState<{ x: number; y: number }[]>([]);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);
  const lock = useRef(false);

  const q = round[index];
  const goals = results.filter(r => r === 'goal').length;

  // 3D sahna: faqat shu sahifa ochilganda yuklanadi (alohida chunk)
  useEffect(() => {
    if (!has3d || !canvasRef.current) return;
    let alive = true;
    import('../../games/penalty/scene').then(({ PenaltyScene }) => {
      if (!alive || !canvasRef.current) return;
      sceneRef.current = new PenaltyScene(canvasRef.current, { reducedMotion: prefersReducedMotion() });
      measure();
    });
    return () => { alive = false; sceneRef.current?.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has3d]);

  /** Javob tugmalari darvoza burchaklari ustida turadi */
  const measure = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const sc = sceneRef.current;
    if (sc) {
      sc.resize(width, height);
      setAnchors(CORNERS.map(c => sc.project(c)));
    } else {
      // 3D yo'q: oddiy 2D darvoza (CSS) — burchaklar foizda
      const gw = Math.min(width * 0.86, 520), gh = gw * (GOAL_H / GOAL_W);
      const left = (width - gw) / 2, top = height * 0.62 - gh;
      setAnchors(CORNERS.map(c => {
        const p = cornerPoint(c);
        return { x: left + ((p.x + GOAL_W / 2) / GOAL_W) * gw, y: top + (1 - p.y / GOAL_H) * gh };
      }));
    }
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [measure]);

  const start = () => {
    if (!name.trim()) return;
    setRound(makeRound(topic, level));
    setIndex(0); setResults([]); setPoints(0); setStreak(0); setChosen(null);
    setTimeLeft(KICK_SECONDS);
    lock.current = false;
    sceneRef.current?.reset();
    markGameStart(GAME_ID);
    gameSound.playStart();
    setPhase('aim');
  };

  /** Zarba: tanlangan burchak (yoki vaqt tugasa — null) */
  const kick = useCallback(async (corner: Corner | null) => {
    if (lock.current || phase !== 'aim' || !q) return;
    lock.current = true;
    setChosen(corner);
    setPhase('kicking');
    const correct = corner !== null && corner === q.answer;
    recordGameAnswer({ gameId: GAME_ID, isCorrect: correct, subject: q.subject, topic: q.topic });
    gameSound.playMove();
    const dive = keeperDive(corner, correct);
    await sceneRef.current?.shoot(corner ?? 'center', dive, correct);
    if (!sceneRef.current) await new Promise(r => setTimeout(r, 250));
    if (correct) {
      setPoints(p => p + goalPoints(streak));
      setStreak(s => s + 1);
      if (streak + 1 >= 3) gameSound.playCombo(streak + 1); else gameSound.playCorrect();
    } else {
      setStreak(0);
      gameSound.playWrong();
    }
    setResults(r => [...r, correct ? 'goal' : 'save']);
    setPhase('result');
  }, [phase, q, streak]);

  const next = useCallback(() => {
    if (index + 1 >= KICKS) { setPhase('finished'); return; }
    sceneRef.current?.reset();
    setIndex(i => i + 1);
    setChosen(null);
    setTimeLeft(KICK_SECONDS);
    lock.current = false;
    setPhase('aim');
  }, [index]);

  // Natija ko'rsatilgach keyingi zarbaga avtomatik o'tish
  useEffect(() => {
    if (phase !== 'result') return;
    const t = setTimeout(next, chosen === q?.answer ? 1300 : 2400);
    return () => clearTimeout(t);
  }, [phase, next, chosen, q]);

  // Zarba vaqti
  useEffect(() => {
    if (phase !== 'aim') return;
    const t = setInterval(() => setTimeLeft(s => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase, index]);
  useEffect(() => {
    if (phase !== 'aim') return;
    if (timeLeft <= 5 && timeLeft > 0) gameSound.playTick(timeLeft <= 3);
    if (timeLeft <= 0) void kick(null);
  }, [timeLeft, phase, kick]);

  // Klaviatura: 1–4
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'aim') return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) void kick((n - 1) as Corner);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, kick]);

  // O'yin tugadi: rekord, reyting
  useEffect(() => {
    if (phase !== 'finished') return;
    if (goals >= 7) gameSound.playVictory(); else gameSound.playGameOver();
    finishStage('penalty', starsFor(goals));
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

  const stars = starsFor(goals);
  const feedback = useMemo(() => {
    if (phase !== 'result' || !q) return null;
    if (results[results.length - 1] === 'goal') return { ok: true, title: 'Gol!', text: streak >= 3 ? `${streak} ta ketma-ket gol` : "To'g'ri javob" };
    return { ok: false, title: chosen === null ? 'Vaqt tugadi' : 'Darvozabon ushladi', text: `To'g'ri javob: ${q.options[q.answer]}` };
  }, [phase, q, results, chosen, streak]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-white font-sans text-graphite">
      <GameHeader gameId={GAME_ID} muted={muted} onToggleMute={() => setMuted(gameSound.toggleMute())} />

      <div ref={stageRef} className="relative flex-1 overflow-hidden bg-[#1C3557]">
        {has3d ? (
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
        ) : (
          <FlatGoal />
        )}

        {/* O'yin davomida: zarbalar ketma-ketligi va ball */}
        {phase !== 'start' && phase !== 'finished' && q && (
          <div className="absolute inset-x-0 top-0 z-10 p-3 sm:p-4">
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <ol className="flex gap-1.5" aria-label={`${KICKS} ta zarbadan ${index + 1}-zarba`}>
                {Array.from({ length: KICKS }, (_, i) => {
                  const r = results[i];
                  return (
                    <li
                      key={i}
                      aria-label={r === 'goal' ? `${i + 1}: gol` : r === 'save' ? `${i + 1}: ushlandi` : `${i + 1}: navbatda`}
                      className={`h-2.5 w-2.5 rounded-full border sm:h-3 sm:w-3 ${r === 'goal' ? 'border-tick bg-tick' : r === 'save' ? 'border-pen bg-pen' : i === index ? 'border-white bg-white/70' : 'border-white/60'}`}
                    />
                  );
                })}
              </ol>
              <p className="whitespace-nowrap rounded-control bg-black/35 px-3 py-1 text-sm font-semibold tabular-nums text-white">{points} ball</p>
            </div>

            <div className="mx-auto mt-3 max-w-2xl rounded-card bg-white/95 px-4 py-3 shadow-lg" aria-live="polite">
              <p className="text-xs font-medium text-muted">{index + 1}-zarba · {q.subject}</p>
              <h2 className="mt-0.5 font-sans text-lg font-semibold leading-snug tracking-normal text-graphite sm:text-xl">{q.text}</h2>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div
                  className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${timeLeft <= 5 ? 'bg-pen' : 'bg-ink'}`}
                  style={{ width: `${phase === 'aim' ? (timeLeft / KICK_SECONDS) * 100 : 0}%` }}
                />
              </div>
              <p className="sr-only">{phase === 'aim' ? `${timeLeft} soniya qoldi` : ''}</p>
            </div>
          </div>
        )}

        {/* Javoblar darvoza burchaklarida */}
        {(phase === 'aim' || phase === 'kicking' || phase === 'result') && q && anchors.length === 4 && (
          <div role="group" aria-label="Javobni tanlang: zarba shu burchakka ketadi">
            {CORNERS.map(c => {
              const a = anchors[c];
              const isChosen = chosen === c;
              const reveal = phase === 'result';
              const state = reveal && c === q.answer ? 'right' : reveal && isChosen ? 'wrong' : 'idle';
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => void kick(c)}
                  disabled={phase !== 'aim'}
                  aria-label={`${c + 1}. ${CORNER_NAMES[c]} burchak: ${q.options[c]}`}
                  className={`absolute z-20 flex min-h-10 max-w-[38vw] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-control border-2 px-2.5 py-1 text-left text-base font-semibold shadow-md transition-colors sm:max-w-[16rem] ${
                    state === 'right' ? 'border-tick bg-tick text-white'
                      : state === 'wrong' ? 'border-pen bg-pen text-white'
                        : isChosen ? 'border-ink bg-ink text-white'
                          : 'border-white bg-white/95 text-graphite hover:border-ink focus-visible:border-ink'
                  } focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default disabled:opacity-100 cursor-pointer`}
                  style={{ left: a.x, top: a.y }}
                >
                  <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs ${state === 'idle' && !isChosen ? 'bg-ink-soft text-ink' : 'bg-white/25 text-current'}`}>{c + 1}</span>
                  <span className="min-w-0 break-words">{q.options[c]}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Zarba natijasi */}
        {feedback && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center px-4" role="status">
            <div className={`flex items-center gap-3 rounded-card px-5 py-3 text-white shadow-xl ${feedback.ok ? 'bg-tick' : 'bg-pen'}`}>
              {feedback.ok ? <Check className="h-6 w-6" aria-hidden="true" /> : <X className="h-6 w-6" aria-hidden="true" />}
              <div>
                <p className="text-lg font-bold leading-tight">{feedback.title}</p>
                <p className="text-sm opacity-90">{feedback.text}</p>
              </div>
            </div>
          </div>
        )}

        {/* Boshlash */}
        {phase === 'start' && (
          <div className="absolute inset-0 z-30 flex items-end justify-center overflow-y-auto p-4 sm:items-center">
            <form
              onSubmit={e => { e.preventDefault(); start(); }}
              className="w-full max-w-md rounded-sheet bg-white p-5 shadow-2xl sm:p-6"
            >
              <h1 className="text-2xl font-semibold tracking-tight text-graphite">Penalti</h1>
              <p className="mt-1 text-base text-muted">Savolni o'qing va to'g'ri javob turgan burchakka zarba bering. 10 ta zarba, har biriga {KICK_SECONDS} soniya.</p>

              <div className="mt-5 space-y-4">
                <Field label="Ism va familiya" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ali Valiyev" required />

                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium text-graphite">Savollar</legend>
                  <div className="flex flex-wrap gap-2">
                    {TOPICS.map(t => (
                      <label key={t.id} className={`cursor-pointer rounded-control border px-3 py-2 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink ${topic === t.id ? 'border-ink bg-ink text-white' : 'border-line bg-white text-graphite hover:border-muted'}`}>
                        <input type="radio" name="topic" value={t.id} checked={topic === t.id} onChange={() => setTopic(t.id)} className="sr-only" />
                        {t.label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                {topic === 'math' && (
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
                )}
              </div>

              <Button type="submit" size="lg" fullWidth className="mt-6" disabled={!name.trim()}>Zarbalarni boshlash</Button>
              {best > 0 && <p className="mt-3 text-center text-sm text-muted">Eng yaxshi natijangiz: {best} ball</p>}
            </form>
          </div>
        )}

        {/* Yakun */}
        {phase === 'finished' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-sheet bg-white p-6 text-center shadow-2xl" role="status">
              <div className="flex justify-center gap-1" aria-label={`${stars} yulduz`}>
                {[1, 2, 3].map(i => <Star key={i} aria-hidden="true" className={`h-8 w-8 ${i <= stars ? 'fill-amber-400 text-amber-400' : 'fill-zinc-200 text-zinc-200'}`} />)}
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-graphite">{KICKS} ta zarbadan {goals} ta gol</h2>
              <p className="mt-1 text-base text-muted">{points} ball{points >= best && points > 0 ? ' — yangi rekord' : ''}</p>
              <ol className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
                {results.map((r, i) => <li key={i} className={`h-3 w-3 rounded-full ${r === 'goal' ? 'bg-tick' : 'bg-pen'}`} />)}
              </ol>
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

/** WebGL bo'lmagan qurilmalar uchun oddiy 2D darvoza */
function FlatGoal() {
  return (
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#1C3557] via-[#4A5D86] to-[#2F7D3A]">
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-[repeating-linear-gradient(0deg,#2F7D3A_0,#2F7D3A_24px,#378A43_24px,#378A43_48px)]" />
      <div
        className="absolute left-1/2 -translate-x-1/2 border-x-[6px] border-t-[6px] border-white bg-[repeating-linear-gradient(90deg,transparent_0,transparent_14px,rgba(255,255,255,.25)_14px,rgba(255,255,255,.25)_15px),repeating-linear-gradient(0deg,transparent_0,transparent_14px,rgba(255,255,255,.25)_14px,rgba(255,255,255,.25)_15px)]"
        style={{ width: 'min(86%, 520px)', aspectRatio: `${GOAL_W} / ${GOAL_H}`, bottom: '38%' }}
      />
    </div>
  );
}
