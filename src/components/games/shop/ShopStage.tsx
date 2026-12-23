import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ShoppingBasket } from 'lucide-react';
import { webglAvailable } from '../../../games/penalty/geometry';
import type { Order } from '../../../games/shop/engine';
import type { ShopScene } from '../../../games/shop/scene';

/** Sahnaga buyruqlar. Promise harakat tugaganda bajariladi; 3D bo'lmasa — darhol. */
export interface ShopStageHandle {
  enter: (who: number, order: Order) => Promise<void>;
  pay: (amount: number) => Promise<void>;
  serve: (change: number[]) => Promise<void>;
  puzzled: () => void;
  pleased: () => void;
  reset: () => void;
}

const ShopStage = forwardRef<ShopStageHandle, { caption: string }>(function ShopStage({ caption }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ShopScene | null>(null);
  const ready = useRef<Promise<ShopScene | null>>(Promise.resolve(null));
  const [has3d, setHas3d] = useState(webglAvailable);

  useEffect(() => {
    if (!has3d) { ready.current = Promise.resolve(null); return; }
    let alive = true;
    const fit = () => { const r = box.current?.getBoundingClientRect(); if (r) scene.current?.resize(r.width, r.height); };
    const ro = new ResizeObserver(fit);
    ready.current = import('../../../games/shop/scene').then(({ ShopScene }) => {
      if (!alive || !canvas.current || !box.current) return null;
      scene.current = new ShopScene(canvas.current, { reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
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
    enter: async (who, order) => { await (await live())?.enter(who, order); },
    pay: async amount => { await (await live())?.pay(amount); },
    serve: async change => { await (await live())?.serve(change); },
    puzzled: () => scene.current?.puzzled(),
    pleased: () => scene.current?.pleased(),
    reset: () => scene.current?.reset(),
    };
  }, []);

  return (
    <>
    <div ref={box} className="relative h-[30dvh] min-h-[190px] w-full shrink-0 overflow-hidden bg-[#F1E4CB] sm:h-[36dvh]">
      {has3d ? <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" /> : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#F1E4CB] from-65% to-[#C98F55] to-65%" aria-hidden="true">
          <ShoppingBasket className="h-24 w-24 text-[#1E6B52]" strokeWidth={1.5} />
        </div>
      )}
    </div>
    <p className="min-h-10 border-b-2 border-line bg-white px-4 py-2 text-center text-base font-semibold text-graphite sm:py-2.5 sm:text-lg" role="status">{caption}</p>
    </>
  );
});

export default ShopStage;
