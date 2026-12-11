import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Sparkles, RotateCcw, Trophy } from 'lucide-react';
import FormattedText from '../../components/FormattedText';
import MistakeExplainerModal from '../../components/MistakeExplainerModal';
import { isAnswerCorrect } from '../../utils/scoring';

/**
 * "Xatolar ustida ishlash" — test natijasidagi xato qilingan savollardan tuzilgan mashq.
 * Bu bosqichda to'g'ri javoblar allaqachon ochiq (test topshirilgan), shuning uchun
 * tekshiruv brauzerda bo'ladi va hech narsa serverga yozilmaydi.
 */

interface PracticeQuestion {
  questionText: string;
  options: string[];
  correctOption?: string;
  correctAnswerText?: string;
  studentAnswer?: string;
}

interface PracticeState {
  title: string;
  backTo?: string;
  questions: PracticeQuestion[];
}

const STORAGE_KEY = 'practice_mistakes';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadState(locationState: unknown): PracticeState | null {
  const fromNav = locationState as PracticeState | null;
  if (fromNav?.questions?.length) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fromNav)); } catch { /* ignore */ }
    return fromNav;
  }
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function PracticeMistakes() {
  const location = useLocation();
  const navigate = useNavigate();
  const initial = useMemo(() => loadState(location.state), [location.state]);

  const [round, setRound] = useState<PracticeQuestion[]>(() =>
    initial ? shuffle(initial.questions).map(q => ({ ...q, options: shuffle(q.options || []) })) : []
  );
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [stillWrong, setStillWrong] = useState<PracticeQuestion[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [explainOpen, setExplainOpen] = useState(false);

  const q = round[index];
  const correctText = q ? (q.correctAnswerText || q.correctOption || '') : '';
  const isRight = (opt: string) => (q ? isAnswerCorrect(opt, q.correctOption, q.options, q.correctAnswerText) : false);

  const choose = (opt: string) => {
    if (!q || selected !== null) return;
    setSelected(opt);
    if (isRight(opt)) setCorrectCount(c => c + 1);
    else setStillWrong(list => [...list, q]);
  };

  const next = () => {
    if (index + 1 >= round.length) {
      setFinished(true);
    } else {
      setIndex(i => i + 1);
      setSelected(null);
    }
  };

  const restartWithWrong = () => {
    setRound(shuffle(stillWrong).map(x => ({ ...x, options: shuffle(x.options || []) })));
    setStillWrong([]);
    setCorrectCount(0);
    setIndex(0);
    setSelected(null);
    setFinished(false);
  };

  // Klaviatura: A–E / 1–5 javob, Enter yoki → keyingi savol
  useEffect(() => {
    if (!q || finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || explainOpen) return;
      const key = e.key.toLowerCase();
      let idx = -1;
      if (/^[a-e]$/.test(key)) idx = key.charCodeAt(0) - 97;
      else if (/^[1-5]$/.test(key)) idx = Number(key) - 1;
      if (idx >= 0 && idx < q.options.length && selected === null) {
        choose(q.options[idx]);
      } else if ((e.key === 'Enter' || e.key === 'ArrowRight') && selected !== null) {
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const back = () => (initial?.backTo ? navigate(initial.backTo) : navigate(-1));

  if (!initial || round.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-lg font-semibold text-zinc-900">Hozircha mashq uchun savol yo'q</h1>
        <p className="max-w-sm text-zinc-600">Test topshirgach, natija sahifasidagi «Xatolar ustida ishlash» bo'limida «Mashqni boshlash» tugmasini bosing. Xato qilgan savollaringiz shu yerda qayta beriladi.</p>
        <button onClick={() => navigate('/')} className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-black cursor-pointer">Bosh sahifaga</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900 font-sans">
      <header className="border-b border-zinc-200 px-6 h-14 flex items-center justify-between sticky top-0 bg-white z-10">
        <button onClick={back} className="flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-900 cursor-pointer">
          <ArrowLeft size={16} /> Natijaga qaytish
        </button>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Xatolar ustida ishlash</p>
          <p className="text-xs font-semibold truncate max-w-[50vw]">{initial.title}</p>
        </div>
      </header>

      {finished ? (
        <main className="max-w-md mx-auto p-6 pt-16 text-center">
          <Trophy size={48} strokeWidth={1.5} className="mx-auto mb-4 text-amber-500" />
          <h1 className="text-2xl font-semibold mb-2">{correctCount} / {round.length} to'g'ri</h1>
          <p className="text-sm text-zinc-500 mb-8">
            {stillWrong.length === 0
              ? "Barakalla! Barcha xatolaringizni tuzatdingiz."
              : `${stillWrong.length} ta savol hali qiyin. Ularni yana bir bor ishlab ko'ring.`}
          </p>
          <div className="flex flex-col gap-2">
            {stillWrong.length > 0 && (
              <button onClick={restartWithWrong} className="flex items-center justify-center gap-2 px-5 py-3 bg-zinc-900 text-white rounded-xl text-sm font-semibold cursor-pointer hover:bg-black">
                <RotateCcw size={16} /> Qolgan xatolarni mashq qilish
              </button>
            )}
            <button onClick={back} className="px-5 py-3 border border-zinc-200 rounded-xl text-sm font-semibold cursor-pointer hover:bg-zinc-50">
              Natijaga qaytish
            </button>
          </div>
        </main>
      ) : (
        <main className="max-w-2xl mx-auto p-4 md:p-8">
          <div className="h-1 w-full bg-zinc-100 rounded mb-6">
            <div className="h-full bg-zinc-900 rounded transition-all" style={{ width: `${((index + (selected ? 1 : 0)) / round.length) * 100}%` }} />
          </div>
          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">{index + 1} / {round.length}</p>
          <h2 className="text-lg font-medium leading-relaxed mb-6"><FormattedText content={q.questionText} /></h2>

          <div className="space-y-2">
            {q.options.map((opt, i) => {
              const answered = selected !== null;
              const right = isRight(opt);
              const isSel = selected === opt;
              let cls = 'border-zinc-200 hover:border-zinc-400';
              if (answered && right) cls = 'border-emerald-500 bg-emerald-50';
              else if (answered && isSel) cls = 'border-rose-500 bg-rose-50';
              else if (answered) cls = 'border-zinc-100 opacity-50';
              return (
                <button
                  key={i}
                  onClick={() => choose(opt)}
                  disabled={answered}
                  className={`w-full text-left px-4 py-3 rounded-md border text-base flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default ${cls}`}
                >
                  <span className="w-6 h-6 shrink-0 rounded-full border border-current/20 flex items-center justify-center text-[11px] font-bold text-zinc-500">
                    {answered && right ? <CheckCircle2 size={18} className="text-emerald-600" /> : answered && isSel ? <XCircle size={18} className="text-rose-600" /> : String.fromCharCode(65 + i)}
                  </span>
                  <span className="flex-1"><FormattedText content={opt} /></span>
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="mt-6 flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
              <p className={`text-sm font-semibold ${isRight(selected) ? 'text-emerald-700' : 'text-rose-700'}`}>
                {isRight(selected) ? "To'g'ri! Endi bu mavzuni bilasiz." : "Yana xato — to'g'ri javob yashil rangda."}
              </p>
              <div className="flex gap-2">
                {!isRight(selected) && (
                  <button onClick={() => setExplainOpen(true)} className="flex items-center gap-1.5 px-4 py-2 border border-zinc-200 rounded-lg text-xs font-semibold cursor-pointer hover:bg-zinc-50">
                    <Sparkles size={14} /> AI tushuntirsin
                  </button>
                )}
                <button onClick={next} className="px-5 py-2 bg-zinc-900 text-white rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer hover:bg-black">
                  {index + 1 >= round.length ? 'Yakunlash' : 'Keyingi'}
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      <MistakeExplainerModal
        isOpen={explainOpen}
        onClose={() => setExplainOpen(false)}
        question={q ? { questionText: q.questionText, options: q.options, studentAnswer: selected || undefined, correctAnswer: String(correctText) } : null}
      />
    </div>
  );
}
