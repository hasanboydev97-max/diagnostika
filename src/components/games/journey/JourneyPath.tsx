import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Star, Check } from 'lucide-react';
import { SECTIONS, STAGES, startStage, type Progress, type Stage } from '../../../lib/journey';
import { gameMeta } from '../ui/gameCatalog';
import { PressButton } from './PressButton';

/** Tugunlar ilon izi bo'ylab: chap-o'ngga siljish (px) */
const ZIGZAG = [0, 52, 78, 52, 0, -52, -78, -52];

interface Props { progress: Progress }

/**
 * O'quv yo'li: bo'limlar bo'yicha bosqichlar. Ochilgan bosqich bosilsa — tavsif kartasi va «Boshlash».
 * Faqat ochiq bosqichlarni boshlash mumkin; joriy bosqich ko'zga tashlanadi.
 */
export default function JourneyPath({ progress }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<number | null>(null);
  const currentRef = useRef<HTMLButtonElement>(null);
  const current = Math.min(progress.unlocked, STAGES.length);

  // Sahifa ochilganda joriy bosqichga tushamiz
  useEffect(() => {
    const el = currentRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.7) window.scrollTo({ top: window.scrollY + r.top - window.innerHeight * 0.4, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-stage]')) setOpen(null); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [open]);

  const play = (s: Stage) => { startStage(s.id); navigate(s.route); };

  return (
    <div className="pb-24">
      {SECTIONS.map(section => {
        const stages = STAGES.filter(s => s.section === section.id);
        const earned = stages.reduce((a, s) => a + (progress.stars[s.id] || 0), 0);
        const sectionOpen = stages[0].id <= current;
        return (
          <section key={section.id} aria-labelledby={`section-${section.id}`} className="mb-14 last:mb-0">
            {/* Bo'lim sarlavhasi */}
            <div
              className="relative z-10 flex items-center gap-4 rounded-[22px] px-5 py-4 text-white shadow-[0_5px_0_var(--lip)]"
              style={{ backgroundColor: sectionOpen ? section.color : '#8D97A8', ['--lip' as string]: sectionOpen ? section.lip : '#6B7586' }}
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white/80">{section.id}-bo'lim</p>
                <h2 id={`section-${section.id}`} className="font-display text-xl font-semibold leading-tight tracking-tight sm:text-2xl">{section.title}</h2>
                <p className="mt-0.5 text-sm text-white/85">{section.note}</p>
              </div>
              <p className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold tabular-nums">
                <Star className="h-4 w-4 fill-[#F5B301] text-[#F5B301]" aria-hidden="true" />
                {earned}/{stages.length * 3}
                <span className="sr-only">yulduz</span>
              </p>
            </div>

            <ol className="relative mt-12 flex flex-col items-center gap-14">
              {stages.map((s, i) => {
                const meta = gameMeta(s.gameId);
                const Icon = meta?.icon;
                const unlocked = s.id <= current;
                const isCurrent = s.id === current && !(progress.stars[s.id] > 0 && s.id === STAGES.length);
                const stars = progress.stars[s.id] || 0;
                const done = stars > 0;
                const x = ZIGZAG[(s.id - 1) % ZIGZAG.length];
                const bg = !unlocked ? '#E3E8F0' : section.color;
                const lip = !unlocked ? '#C4CCD9' : section.lip;
                const isOpen = open === s.id;
                return (
                  <li key={s.id} data-stage className="relative flex flex-col items-center" style={{ transform: `translateX(${x}px)`, zIndex: isOpen ? 30 : undefined }}>
                    {isCurrent && !isOpen && (
                      <div className="absolute -top-12 z-[1] whitespace-nowrap rounded-xl border-2 border-line bg-white px-3 py-1.5 text-sm font-semibold shadow-sm motion-safe:animate-[bob_2.4s_ease-in-out_infinite]" style={{ color: section.color }}>
                        {done ? 'Qayta o\'ynash' : 'Boshlash'}
                        <span aria-hidden="true" className="absolute -bottom-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-line bg-white" />
                      </div>
                    )}
                    <button
                      ref={isCurrent ? currentRef : undefined}
                      type="button"
                      onClick={() => setOpen(isOpen ? null : s.id)}
                      aria-expanded={isOpen}
                      aria-label={`${s.id}-bosqich: ${meta?.title}. ${unlocked ? (done ? `${stars} yulduz` : isCurrent ? 'joriy bosqich' : 'ochiq') : 'yopiq'}`}
                      className="relative flex h-[68px] w-[76px] items-center justify-center rounded-[50%] transition-[transform,box-shadow] duration-75 active:translate-y-[5px] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink cursor-pointer"
                      style={{ backgroundColor: bg, boxShadow: `0 7px 0 ${lip}` }}
                    >
                      {isCurrent && <span aria-hidden="true" className="pointer-events-none absolute -inset-2.5 rounded-[50%] border-4 opacity-60 motion-safe:animate-pulse" style={{ borderColor: section.color }} />}
                      {!unlocked ? <Lock className="h-7 w-7 text-[#8D97A8]" aria-hidden="true" />
                        : done && !isCurrent ? <Check className="h-8 w-8 text-white" strokeWidth={3} aria-hidden="true" />
                          : Icon && <Icon className="h-8 w-8 text-white" strokeWidth={2.25} aria-hidden="true" />}
                    </button>
                    {unlocked && (
                      <div className="mt-3 flex gap-0.5" aria-hidden="true">
                        {[1, 2, 3].map(k => <Star key={k} className={`h-4 w-4 ${k <= stars ? 'fill-[#F5B301] text-[#D99A00]' : 'fill-line text-line'}`} />)}
                      </div>
                    )}

                    {/* Bosqich kartasi */}
                    {isOpen && (
                      <div
                        role="dialog"
                        aria-label={`${s.id}-bosqich`}
                        className="absolute top-[calc(100%+0.75rem)] z-20 w-[min(20rem,calc(100vw-2.5rem))] rounded-[20px] p-4 text-left text-white shadow-xl"
                        style={{ backgroundColor: unlocked ? section.color : '#5B6472', transform: `translateX(${-x * 0.6}px)` }}
                      >
                        <span aria-hidden="true" className="absolute -top-1.5 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45" style={{ backgroundColor: unlocked ? section.color : '#5B6472', marginLeft: `${x * 0.6}px` }} />
                        <p className="text-sm text-white/80">{s.id}-bosqich</p>
                        <h3 className="font-display text-lg font-semibold leading-snug">{meta?.title}</h3>
                        <p className="mt-1 text-sm text-white/90">{unlocked ? s.goal : `Avval ${s.id - 1}-bosqichni tugating.`}</p>
                        {unlocked && (
                          <PressButton className="mt-3" size="md" variant="quiet" style={{ color: section.color, boxShadow: `0 4px 0 ${section.lip}`, borderColor: 'white' }} onClick={() => play(s)}>
                            {done ? `Qayta o'ynash` : 'Boshlash'}
                          </PressButton>
                        )}
                      </div>
                    )}
                    {i === stages.length - 1 && <span className="sr-only">{section.title} bo'limi oxiri</span>}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
