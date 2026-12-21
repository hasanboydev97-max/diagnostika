import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Star, X } from 'lucide-react';
import { STAGE_EVENT, SECTIONS, startStage, clearActiveStage, type StageResult } from '../../../lib/journey';
import { gameMeta } from '../ui/gameCatalog';
import { PressButton } from './PressButton';

/**
 * Yo'ldan boshlangan o'yin tugaganda chiqadigan natija oynasi (ilovaning istalgan sahifasida).
 * Yulduzlar, ochilgan yangi bosqich va keyingi qadam: keyingi bosqich yoki yo'lga qaytish.
 */
export default function StageResultSheet() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [result, setResult] = useState<StageResult | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // O'yinning o'z yakun ekrani bir lahza ko'rinsin, keyin natija oynasi chiqadi
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => { clearTimeout(t); t = setTimeout(() => setResult((e as CustomEvent<StageResult>).detail), 900); };
    window.addEventListener(STAGE_EVENT, on);
    return () => { clearTimeout(t); window.removeEventListener(STAGE_EVENT, on); };
  }, []);

  useEffect(() => {
    if (!result) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setResult(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result]);

  const close = () => setResult(null);
  const toPath = () => { clearActiveStage(); setResult(null); navigate('/games'); };
  const goNext = () => {
    if (!result?.next) return toPath();
    startStage(result.next.id);
    setResult(null);
    navigate(result.next.route);
  };

  const passed = !!result && result.stars >= 1;
  const section = result ? SECTIONS.find(s => s.id === result.stage.section)! : SECTIONS[0];
  const title = result ? gameMeta(result.stage.gameId)?.title : '';
  const nextTitle = result?.next ? gameMeta(result.next.gameId)?.title : '';
  const nextOpen = !!result?.next && result.progress.unlocked >= result.next.id;

  return (
    <AnimatePresence>
      {result && (
        <motion.div
          key="sheet"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-graphite/45 p-0 sm:items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stage-result-title"
            onClick={e => e.stopPropagation()}
            initial={reduce ? { opacity: 0 } : { y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 80, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            className="relative w-full max-w-md rounded-t-[28px] bg-white px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-7 text-center shadow-2xl sm:rounded-[28px]"
          >
            <button type="button" onClick={close} aria-label="Yopish va o'yin natijasini ko'rish"
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-paper hover:text-graphite focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <p className="text-sm font-medium" style={{ color: section.color }}>{result.stage.id}-bosqich, {title}</p>

            <div className="mt-4 flex items-end justify-center gap-2" aria-label={`${result.stars} yulduz`}>
              {[1, 2, 3].map(i => (
                <motion.span
                  key={i}
                  initial={reduce ? false : { scale: 0, rotate: -30 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: reduce ? 0 : 0.15 + i * 0.18, type: 'spring', stiffness: 320, damping: 14 }}
                  className={i === 2 ? '-translate-y-2' : ''}
                >
                  <Star aria-hidden="true" className={`${i === 2 ? 'h-16 w-16' : 'h-12 w-12'} ${i <= result.stars ? 'fill-[#F5B301] text-[#D99A00]' : 'fill-line text-line'}`} strokeWidth={1.5} />
                </motion.span>
              ))}
            </div>

            <h2 id="stage-result-title" className="mt-4 font-display text-3xl font-semibold tracking-tight text-graphite">
              {passed ? 'Bosqich bajarildi' : 'Bu safar chiqmadi'}
            </h2>
            <p className="mx-auto mt-2 max-w-xs text-base text-muted">
              {passed
                ? result.unlockedNext && nextTitle ? `Yangi bosqich ochildi: ${nextTitle}.` : result.next ? 'Yulduzlar saqlandi.' : "Yo'lning oxirgi bosqichini tugatdingiz."
                : `Maqsad: ${result.stage.goal.charAt(0).toLowerCase()}${result.stage.goal.slice(1)}. Yana bir urinib ko'ring.`}
            </p>

            <div className="mt-6 grid gap-2.5">
              {passed && result.next && nextOpen ? (
                <PressButton ref={primaryRef} color={section.color} lip={section.lip} onClick={goNext}>Keyingi bosqich</PressButton>
              ) : !passed ? (
                <PressButton ref={primaryRef} color={section.color} lip={section.lip} onClick={close}>Qayta urinish</PressButton>
              ) : null}
              <PressButton ref={passed && !(result.next && nextOpen) ? primaryRef : undefined} variant="quiet" onClick={toPath}>Yo'lga qaytish</PressButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
