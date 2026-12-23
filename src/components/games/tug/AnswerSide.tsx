import { useEffect, useRef, useState } from 'react';
import { makeQuestion } from '../../../games/tug/engine';
import { seededRandom } from '../../../lib/gameRoom';

const RIGHT_MS = 420;
/** Xato javobdan keyin kutish: tavakkal bosib ketaverish foyda bermaydi */
const WRONG_MS = 1600;

interface Props {
  level: number;
  /** Bir xil seed — ikkala o'yinchiga bir xil misollar */
  seed: number;
  color: string;
  lip: string;
  /** 4 ta javob uchun klaviatura tugmalari */
  keys: string[];
  disabled?: boolean;
  /** Bitta ekranda ikki kishi: ixcham va bir vaqtda ikki barmoq bilan bosish ishlaydi */
  shared?: boolean;
  label: string;
  onAnswer: (correct: boolean) => void;
}

/** Bitta o'yinchining misoli va javoblari. Yangi raundda `key` bilan qaytadan yaratiladi */
export default function AnswerSide({ level, seed, color, lip, keys, disabled, shared, label, onAnswer }: Props) {
  const [{ rng, first }] = useState(() => { const r = seededRandom(seed); return { rng: r, first: makeQuestion(level, r) }; });
  const [q, setQ] = useState(first);
  const [picked, setPicked] = useState<number | null>(null);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const pick = (value: number) => {
    if (disabled || lock.current) return;
    lock.current = true;
    const ok = value === q.answer;
    setPicked(value);
    onAnswer(ok);
    timer.current = setTimeout(() => {
      lock.current = false;
      setPicked(null);
      setQ(makeQuestion(level, rng, q.text));
    }, ok ? RIGHT_MS : WRONG_MS);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;

  const keyList = keys.join('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const i = keyList.indexOf(e.key);
      if (e.key.length === 1 && i >= 0) { e.preventDefault(); pickRef.current(q.options[i]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyList, q]);

  const wrong = picked !== null && picked !== q.answer;
  return (
    <section aria-label={label} className="w-full min-w-0 rounded-[24px] border-2 bg-white p-3 sm:p-5" style={{ borderColor: color }}>
      <p className={`text-center font-display font-semibold tabular-nums tracking-tight ${shared ? 'text-2xl sm:text-5xl' : 'text-4xl sm:text-5xl'}`} aria-live={shared ? 'off' : 'polite'}>
        {q.text}<span className="text-muted"> = {wrong ? <b className="text-tick">{q.answer}</b> : '?'}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-3">
        {q.options.map((o, i) => {
          const style = picked !== null && o === q.answer ? { backgroundColor: '#1E7A46', boxShadow: '0 4px 0 #13512E' }
            : picked === o ? { backgroundColor: '#C8312B', boxShadow: '0 4px 0 #8F1F1A' }
              : { backgroundColor: color, boxShadow: `0 4px 0 ${lip}`, opacity: picked !== null ? 0.45 : 1 };
          return (
            <button key={o} type="button" disabled={disabled}
              // Ikki kishi bir vaqtda bosganda brauzer «click» yubormasligi mumkin, shuning uchun pointerdown
              onPointerDown={shared ? e => { if (e.button === 0) pick(o); } : undefined}
              onClick={e => { if (!shared || e.detail === 0) pick(o); }}
              className="relative flex min-h-14 touch-manipulation select-none items-center justify-center rounded-2xl px-2 font-display text-2xl font-semibold tabular-nums text-white transition-[transform,box-shadow] duration-75 enabled:active:translate-y-[4px] enabled:active:!shadow-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink sm:min-h-16 sm:text-3xl cursor-pointer"
              style={style}>
              <span aria-hidden="true" className="absolute left-2 top-1.5 hidden text-xs font-semibold opacity-75 [@media(hover:hover)]:sm:block">{keys[i]}</span>
              {o}
            </button>
          );
        })}
      </div>
    </section>
  );
}
