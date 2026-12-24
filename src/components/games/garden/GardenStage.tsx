import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type PointerEvent } from 'react';
import { Cloud, CloudRain, Flame, Flower2, Leaf, Sprout, Sun } from 'lucide-react';
import { webglAvailable } from '../../../games/penalty/geometry';
import { PLANTS, WEATHER, type Day, type PlantKind, type Weather } from '../../../games/garden/engine';
import type { GardenScene } from '../../../games/garden/scene';

/** Sahnaga buyruqlar. Promise harakat tugaganda bajariladi; 3D bo'lmasa — darhol. */
export interface GardenStageHandle {
  setup: (kinds: PlantKind[]) => Promise<void>;
  plant: (i: number) => Promise<void>;
  day: (day: Day) => Promise<void>;
  pass: (weather: Weather, after: number[], bad: boolean[], growth: number) => Promise<void>;
  pour: (i: number | null) => void;
  moisture: (i: number, v: number) => void;
  shade: (i: number, on: boolean) => void;
  weed: (i: number) => void;
  bug: (i: number) => void;
}

interface Props {
  caption: string;
  kinds: PlantKind[];
  /** O'sish 0..1 — 3D bo'lmagandagi rasm uchun */
  growth: number;
  weather: Weather | null;
  /** Sahnada o'simlik ustida bosib turish — suv quyish (yoki ekish) */
  onHold: (i: number) => void;
  onRelease: () => void;
  onWeed: (i: number) => void;
  onBug: (i: number) => void;
}

const ICON = { quyosh: Sun, bulut: Cloud, yomgir: CloudRain, jazirama: Flame };

const GardenStage = forwardRef<GardenStageHandle, Props>(function GardenStage({ caption, kinds, growth, weather, onHold, onRelease, onWeed, onBug }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<GardenScene | null>(null);
  const ready = useRef<Promise<GardenScene | null>>(Promise.resolve(null));
  const [has3d, setHas3d] = useState(webglAvailable);

  useEffect(() => {
    if (!has3d) { ready.current = Promise.resolve(null); return; }
    let alive = true;
    const fit = () => { const r = box.current?.getBoundingClientRect(); if (r) scene.current?.resize(r.width, r.height); };
    const ro = new ResizeObserver(fit);
    ready.current = import('../../../games/garden/scene').then(({ GardenScene }) => {
      if (!alive || !canvas.current || !box.current) return null;
      scene.current = new GardenScene(canvas.current, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
      fit();
      ro.observe(box.current);
      return scene.current;
    }).catch(() => { if (alive) setHas3d(false); return null; });
    return () => { alive = false; ro.disconnect(); scene.current?.dispose(); scene.current = null; };
  }, [has3d]);

  useImperativeHandle(ref, () => {
    // Kutish paytida sahna qayta yaratilgan bo'lishi mumkin: faqat eng oxirgisi bilan ishlaymiz
    const live = async () => {
      for (;;) {
        const p = ready.current;
        const s = await p;
        if (p === ready.current) return s;
      }
    };
    return {
      setup: async kinds => { (await live())?.setup(kinds); },
      plant: async i => { await (await live())?.plant(i); },
      day: async day => { (await live())?.day(day); },
      pass: async (...a) => { await (await live())?.pass(...a); },
      pour: i => scene.current?.pour(i),
      moisture: (i, v) => scene.current?.moisture(i, v),
      shade: (i, on) => scene.current?.shade(i, on),
      weed: i => scene.current?.weed(i),
      bug: i => scene.current?.bug(i),
    };
  }, []);

  const down = (e: PointerEvent) => {
    if (e.button) return;
    const hit = scene.current?.pick(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.type === 'weed') onWeed(hit.index);
    else if (hit.type === 'bug') onBug(hit.index);
    else { canvas.current?.setPointerCapture(e.pointerId); onHold(hit.index); }
  };
  const move = (e: PointerEvent) => { if (canvas.current && e.pointerType === 'mouse') canvas.current.style.cursor = scene.current?.pick(e.clientX, e.clientY) ? 'pointer' : ''; };
  const WeatherIcon = weather && ICON[weather];
  const Plant2d = growth > 0.7 ? Flower2 : Sprout;

  return (
    <>
      <div ref={box} className="relative h-[34dvh] min-h-[200px] w-full shrink-0 overflow-hidden bg-[#BFE0F2] sm:h-[44dvh]">
        {has3d ? (
          <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-pan-y select-none [-webkit-touch-callout:none]" aria-hidden="true"
            onPointerDown={down} onPointerMove={move} onPointerUp={onRelease} onPointerCancel={onRelease} onLostPointerCapture={onRelease} onContextMenu={e => e.preventDefault()} />
        ) : (
          <div className="absolute inset-0 flex items-end justify-evenly bg-gradient-to-b from-[#BFE0F2] from-70% to-[#7DAE55] to-70% pb-[12%]" aria-hidden="true">
            {kinds.map(k => {
              const Icon = k === 'paporotnik' && growth > 0.7 ? Leaf : Plant2d;
              return <Icon key={k} className="h-24 w-24 origin-bottom text-[#2E7A3A] transition-transform duration-700" strokeWidth={1.5} style={{ transform: `scale(${0.3 + growth * 0.7})` }} />;
            })}
          </div>
        )}
        {weather && WeatherIcon && (
          <p className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-graphite">
            <WeatherIcon className={`h-5 w-5 ${weather === 'jazirama' ? 'text-[#C2410C]' : weather === 'quyosh' ? 'text-[#B7791F]' : 'text-[#33658A]'}`} aria-hidden="true" />{WEATHER[weather].name}
          </p>
        )}
      </div>
      <p className="flex min-h-12 items-center justify-center border-b-2 border-line bg-white px-4 py-1.5 text-center text-base font-semibold leading-snug text-graphite sm:text-lg" role="status">{caption}</p>
      <span className="sr-only">{kinds.map(k => PLANTS[k].name).join(', ')}</span>
    </>
  );
});

export default GardenStage;
