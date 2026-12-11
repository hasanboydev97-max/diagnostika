import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/**
 * «Qizil qalam» lahzasi: o'qituvchi natijani qo'lda doiraga oladi va baho belgisini qo'yadi.
 * Saytdagi yagona sahnaviy harakat — natija ochilganda bir marta chiziladi.
 * Harakatni kamaytirish yoqilgan bo'lsa, belgi animatsiyasiz darhol ko'rinadi.
 */
export default function PenMark({ children, good, delay = 0.9 }: { children: ReactNode; good: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  const draw = (d: number, dur: number) => ({
    initial: { pathLength: reduce ? 1 : 0, opacity: reduce ? 1 : 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: reduce ? { duration: 0 } : { pathLength: { delay: d, duration: dur, ease: 'easeInOut' as const }, opacity: { delay: d, duration: 0.01 } },
  });

  return (
    <span className="relative inline-block px-3 py-1">
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 64"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -inset-x-2 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] overflow-visible text-pen"
      >
        {/* Qo'lda chizilgan, biroz qiyshiq doira: boshi va oxiri ustma-ust tushmaydi */}
        <motion.path
          d="M62 6 C 30 4, 6 14, 7 33 C 8 52, 38 60, 66 58 C 96 56, 116 46, 113 28 C 110 11, 86 4, 52 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          {...draw(delay, 0.7)}
        />
      </svg>
      {/* Baho belgisi: yaxshi natijaga «✓», qolganiga «!» — doira chizilgach qo'yiladi */}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute -right-6 -top-4 h-6 w-6 text-pen">
        {good ? (
          <motion.path d="M4 13 L10 19 L21 4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" {...draw(delay + 0.65, 0.35)} />
        ) : (
          <motion.path d="M12 3 L12 15 M12 20 L12 21" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" {...draw(delay + 0.65, 0.3)} />
        )}
      </svg>
    </span>
  );
}
