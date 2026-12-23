import { useEffect, useRef, useState } from 'react';
import { webglAvailable } from '../../../games/penalty/geometry';
import { WIN_LEAD } from '../../../games/tug/engine';
import type { TugScene } from '../../../games/tug/scene';

const LEFT = '#1F3A93';
const RIGHT = '#B4501E';

interface Props {
  scores: readonly [number, number];
  names: readonly [string, string];
  /** 0/1 — g'olib, 'draw' — durang, null — o'yin davom etmoqda */
  result: 0 | 1 | 'draw' | null;
  /** Har yangi raundda o'zgaradi */
  round: number;
}

/** 3D maydon: ballar o'zgarsa jamoalar tortadi, natijada g'oliblar quvonadi. WebGL bo'lmasa — oddiy arqon chizig'i */
export default function TugStage({ scores, names, result, round }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<TugScene | null>(null);
  const [has3d, setHas3d] = useState(webglAvailable);
  const lead = scores[0] - scores[1];
  const prev = useRef(scores);
  const now = useRef({ lead, result });
  now.current = { lead, result };

  useEffect(() => {
    if (!has3d) return;
    let alive = true;
    const fit = () => { const r = box.current?.getBoundingClientRect(); if (r) scene.current?.resize(r.width, r.height); };
    const ro = new ResizeObserver(fit);
    import('../../../games/tug/scene').then(({ TugScene }) => {
      if (!alive || !canvas.current || !box.current) return;
      scene.current = new TugScene(canvas.current, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
      fit();
      ro.observe(box.current);
      // Sahna kech yuklansa — joriy holatga keltiramiz
      scene.current.pull(now.current.lead, null);
      if (now.current.result !== null) scene.current.finish(now.current.result === 'draw' ? null : now.current.result);
    }).catch(() => { if (alive) setHas3d(false); });
    return () => { alive = false; ro.disconnect(); scene.current?.dispose(); scene.current = null; };
  }, [has3d]);

  useEffect(() => { prev.current = [0, 0]; scene.current?.reset(); }, [round]);

  useEffect(() => {
    const [l, r] = prev.current;
    prev.current = scores;
    if (scores[0] === l && scores[1] === r) return;
    scene.current?.pull(scores[0] - scores[1], scores[0] - l >= scores[1] - r ? 0 : 1);
  }, [scores]);

  useEffect(() => {
    if (result !== null) scene.current?.finish(result === 'draw' ? null : result);
  }, [result]);

  const chip = (name: string, score: number, color: string, right?: boolean) => (
    <div className={`flex min-w-0 max-w-[46%] items-center gap-2 rounded-2xl px-3 py-1.5 text-white ${right ? 'flex-row-reverse' : ''}`} style={{ backgroundColor: color }}>
      <span className="min-w-0 truncate text-sm font-semibold sm:text-base">{name}</span>
      <span className="font-display text-xl font-semibold tabular-nums sm:text-2xl">{score}</span>
    </div>
  );

  return (
    <div ref={box} className="relative h-[38dvh] min-h-[200px] w-full shrink-0 overflow-hidden bg-[#A9D1EE] sm:h-[42dvh]">
      {has3d ? <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" /> : (
        <div className="absolute inset-0 flex items-center bg-gradient-to-b from-[#A9D1EE] from-60% to-[#6E9A42] to-60% px-6" aria-hidden="true">
          <div className="relative h-3 w-full rounded-full bg-[#C9A56B]">
            <span className="absolute left-1/2 top-[-22px] h-14 w-1 bg-white" />
            <span className="absolute top-[-10px] h-8 w-5 -translate-x-1/2 rounded bg-pen transition-[left] duration-500"
              style={{ left: `${50 - (Math.max(-WIN_LEAD, Math.min(WIN_LEAD, lead)) / WIN_LEAD) * 42}%` }} />
          </div>
        </div>
      )}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        {chip(names[0], scores[0], LEFT)}
        {chip(names[1], scores[1], RIGHT, true)}
      </div>
      <p className="sr-only" aria-live="polite">
        {lead === 0 ? 'Kuchlar teng' : `${names[lead > 0 ? 0 : 1]} ${Math.abs(lead)} qadam oldinda`}
      </p>
    </div>
  );
}
