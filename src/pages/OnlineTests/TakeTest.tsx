import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2, ArrowLeft, AlertTriangle, Swords, Volume2, VolumeX, Flag, Type } from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import MagicButton from '../../components/MagicButton';
import confetti from 'canvas-confetti';
import FormattedText from '../../components/FormattedText';
import { queueSubmission, flushPendingSubmissions, hasPendingSubmission, isNetworkError, type SubmitResponse } from '../../lib/pendingSubmissions';
import MeshGradient from '../../components/ui/MeshGradient';
import { tts } from '../../utils/textToSpeech';

import { db } from '../../lib/db';
import { generateDiagnosticSummary } from '../../lib/gemini';
import { isAnswerCorrect } from '../../utils/scoring';
import { formatDateTime } from '../../utils/formatDate';


const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// ─── Helpers defined outside component ───────────────────────────────────────

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function TimerRing({ timeLeft, totalTime }: { timeLeft: number; totalTime: number }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(timeLeft / Math.max(totalTime, 1), 1);
  const dashOffset = circumference * (1 - ratio);
  const isUrgent = timeLeft <= 60;
  const isCritical = timeLeft <= 10;

  return (
    <div className={`flex items-center gap-2 ${isUrgent ? 'text-red-500' : 'text-black'}`}>
      <div className={isCritical ? 'animate-pulse' : ''}>
        <svg width="40" height="40" viewBox="0 0 40 40">
          <circle
            cx="20" cy="20" r={radius} fill="none"
            stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.5"
          />
          <circle
            cx="20" cy="20" r={radius} fill="none"
            stroke={isUrgent ? '#ef4444' : '#111'}
            strokeWidth="2.5"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform="rotate(-90 20 20)"
            style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.5s ease' }}
          />
        </svg>
      </div>
      <span className="text-[11px] font-bold uppercase tracking-[0.2em]">
        {formatTime(timeLeft)}
      </span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function TakeTest() {
  const { testId } = useParams();
  const navigate = useNavigate();

  const [test, setTest] = useState<any>(null);
  const [studentName, setStudentName] = useState('');
  const [started, setStarted] = useState(false);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [timeStatus, setTimeStatus] = useState<'open' | 'early' | 'closed'>('open');
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Custom cursor
  const [mousePosition, setMousePosition] = useState({ x: -100, y: -100 });
  const [isHovering, setIsHovering] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // "Keyin qaytaman" belgisi qo'yilgan savollar
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const toggleFlag = (idx: number) => {
    setFlagged(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  };

  // Shrift kattaligi (telefonda o'qish qulayligi uchun), brauzerda eslab qolinadi
  const FONT_SCALES = ['sm', 'md', 'lg'] as const;
  const [fontScale, setFontScale] = useState<typeof FONT_SCALES[number]>(() => {
    const saved = localStorage.getItem('take_font_scale');
    return saved === 'sm' || saved === 'lg' ? saved : 'md';
  });
  const cycleFontScale = () => {
    setFontScale(prev => {
      const next = FONT_SCALES[(FONT_SCALES.indexOf(prev) + 1) % FONT_SCALES.length];
      localStorage.setItem('take_font_scale', next);
      return next;
    });
  };
  const questionTextClass = { sm: 'text-base', md: 'text-lg', lg: 'text-2xl' }[fontScale];
  const optionTextClass = { sm: 'text-sm', md: 'text-base', lg: 'text-xl' }[fontScale];

  // Stop speaking when question changes or unmounts
  useEffect(() => {
    tts.stop();
    setIsSpeaking(false);
  }, [currentQIndex]);

  useEffect(() => {
    return () => {
      tts.stop();
    };
  }, []);

  const toggleSpeakCurrentQuestion = () => {
    if (isSpeaking) {
      tts.stop();
      setIsSpeaking(false);
    } else {
      const q = test?.questions?.[currentQIndex];
      if (!q) return;
      const textToRead = `${currentQIndex + 1}-savol. ${q.questionText}. Variantlar: ${q.options ? q.options.join(', ') : ''}`;
      setIsSpeaking(true);
      tts.speak(textToRead, {
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }
  };

  // ✅ savedProgress: localStorage dan o'qilgan — confirm kutayotgan holat
  // Bu state started=true QILMAYDI — async state bug'idan xoli
  const [savedProgress, setSavedProgress] = useState<{ studentName: string; answers: Record<number,string>; timeLeft: number|null; currentQIndex: number; shuffledQuestions: any[] } | null>(null);

  const violations = useRef(0);
  const submitRef = useRef(false);
  const milestonesFired = useRef<Set<number>>(new Set());
  const totalTimeRef = useRef<number>(0);
  // ✅ Ref mirror — stale closure'lardan himoya
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const studentNameRef = useRef(studentName);
  studentNameRef.current = studentName;

  // ✅ FIX: useMemo — testId o'zgarmasa SAVE_KEY qayta hisoblanmaydi
  const SAVE_KEY = useMemo(() => `test_progress_${testId}`, [testId]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => setMousePosition({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  // ✅ FIX 1: localStorage o'qish — started=true qilmaymiz, faqat prompt ko'rsatamiz
  useEffect(() => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      try {
        const p = JSON.parse(raw);
        if (p.started && p.studentName && Object.keys(p.answers || {}).length > 0 && Array.isArray(p.shuffledQuestions)) {
          setSavedProgress(p);
        } else if (p.studentName) {
          setStudentName(p.studentName);
        }
      } catch {
        localStorage.removeItem(SAVE_KEY);
      }
    }
    fetchTest();
  }, [testId]);

  // Auto-save to localStorage
  useEffect(() => {
    if (started && test?.questions) {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        studentName, answers, timeLeft, started, currentQIndex, shuffledQuestions: test.questions,
        flagged: [...flagged]
      }));
    }
  }, [answers, timeLeft, started, studentName, currentQIndex, test?.questions, flagged]);

  const fetchTest = async (attempt = 0) => {
    try {
      let fetchedTest = null;
      if (testId) {
        const localTest = await db.getDiagnosticTest(testId);
        if (localTest) {
          fetchedTest = {
            ...localTest,
            isDiagnostic: true,
            title: `${localTest.grade}-sinf Diagnostika Testi`,
            subject: 'Diagnostika'
          };
        }
      }
      
      if (!fetchedTest) {
        // ✅ FIX: AbortController bilan timeout — server uyg'onishini kutamiz
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout
        try {
          const res = await fetch(`${API_URL}/online-tests/${testId}`, { signal: controller.signal });
          clearTimeout(timeoutId);
          if (!res.ok) throw new Error(`Server xatosi: ${res.status}`);
          fetchedTest = await res.json();
        } catch (fetchErr: any) {
          clearTimeout(timeoutId);
          // ✅ RETRY: Cold start yoki vaqtinchalik xato bo'lsa, 3 marta qayta urinib ko'ramiz
          if (attempt < 3) {
            const delay = (attempt + 1) * 1500; // 1.5s, 3s, 4.5s
            console.warn(`Test yuklashda xato, ${delay}ms kutib qayta urinilmoqda... (${attempt + 1}/3)`);
            setTimeout(() => fetchTest(attempt + 1), delay);
            return; // setLoading(false) chaqirmaymiz — hali urinmoqdamiz
          }
          throw fetchErr;
        }
      }

      // Check localStorage for previously shuffled questions
      const saved = localStorage.getItem(SAVE_KEY);
      let previouslyShuffled = null;
      if (saved) {
        try {
          const p = JSON.parse(saved);
          if (p.shuffledQuestions) {
            previouslyShuffled = p.shuffledQuestions;
          }
        } catch (e) {}
      }

      if (previouslyShuffled) {
        fetchedTest.questions = previouslyShuffled;
      } else if (fetchedTest.questions) {
        // Shuffle questions and their options for new test taker
        const shuffleArray = (arr: any[]) => {
          const shuffled = [...arr];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          return shuffled;
        };
        
        fetchedTest.questions = shuffleArray(fetchedTest.questions).map((q: any) => {
          let correctAnswerText = q.correctOption;
          if (typeof q.correctOption === 'string' && q.options && q.options.length > 0) {
            const letterMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
            const cNorm = String(q.correctOption).toLowerCase().replace(/[^a-z]/g, '');
            if (letterMap[cNorm] !== undefined && q.options[letterMap[cNorm]] !== undefined) {
              correctAnswerText = q.options[letterMap[cNorm]];
            }
          }
          return {
            ...q,
            correctAnswerText,
            options: Array.isArray(q.options) ? shuffleArray(q.options) : q.options
          };
        });
      }

      setTest(fetchedTest);
      checkTimeLimit(fetchedTest);
    } catch (error) {
      console.error(error);
      toast.error('Test yuklanmadi. Iltimos, sahifani yangilang.');
      navigate('/online-tests');
    } finally {
      setLoading(false);
    }
  };


  const checkTimeLimit = (testData: any) => {
    const now = new Date();
    if (testData.startTime && now < new Date(testData.startTime)) setTimeStatus('early');
    else if (testData.endTime && now > new Date(testData.endTime)) setTimeStatus('closed');
    else setTimeStatus('open');
  };

  const launchTest = useCallback(async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen failed', err);
    }
    setStarted(true);
  }, []);

  const handleStart = async () => {
    if (!studentName.trim()) { toast.error("Iltimos ismingizni kiriting."); return; }
    if (test?.durationMinutes) {
      const totalSecs = test.durationMinutes * 60;
      setTimeLeft(totalSecs);
      totalTimeRef.current = totalSecs;
    }
    await launchTest();
  };

  // ✅ FIX 2: handleResume — barcha setState SINXRON bajariladi, KEYIN launchTest
  // React 18 automatic batching: barcha setState bir render cycle'da bajariladi
  const handleResume = async () => {
    if (!savedProgress) return;
    setStudentName(savedProgress.studentName);
    setAnswers(savedProgress.answers || {});
    setCurrentQIndex(savedProgress.currentQIndex || 0);
    setFlagged(new Set((savedProgress as any).flagged || []));
    if (savedProgress.timeLeft && savedProgress.timeLeft > 0) {
      setTimeLeft(savedProgress.timeLeft);
      totalTimeRef.current = savedProgress.timeLeft;
    } else if (test?.durationMinutes) {
      const totalSecs = test.durationMinutes * 60;
      setTimeLeft(totalSecs);
      totalTimeRef.current = totalSecs;
    }
    if (savedProgress.shuffledQuestions && test) {
      setTest((prev: any) => ({ ...prev, questions: savedProgress.shuffledQuestions }));
    }
    const answeredCount = Object.keys(savedProgress.answers || {}).length;
    const total = savedProgress.shuffledQuestions?.length || 1;
    [25, 50, 75].forEach(ms => { if ((answeredCount / total) * 100 >= ms) milestonesFired.current.add(ms); });
    setSavedProgress(null);
    await launchTest();
  };

  // ✅ FIX 3: Tozalab yangidan boshlash — savollar qayta shufflelanadi
  const handleClearAndRestart = () => {
    localStorage.removeItem(SAVE_KEY);
    setSavedProgress(null);
    setStudentName('');
    setAnswers({});
    setCurrentQIndex(0);
    setTimeLeft(null);
    totalTimeRef.current = 0;
    violations.current = 0;
    submitRef.current = false;
    milestonesFired.current = new Set();
    setTest((prev: any) => {
      if (!prev?.questions) return prev;
      const shuffle = (arr: any[]) => { const a = [...arr]; for (let i = a.length-1; i>0; i--) { const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
      return { ...prev, questions: shuffle(prev.questions).map((q: any) => ({ ...q, options: Array.isArray(q.options) ? shuffle(q.options) : q.options })) };
    });
  };

  // Countdown timer
  useEffect(() => {
    if (!started || timeLeft === null || timeLeft <= 0 || submitting) return;
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [started, timeLeft, submitting]);

  // Handle auto-submit on time up safely outside of state updater
  useEffect(() => {
    if (started && timeLeft === 0 && !submitting && !submitRef.current) {
      toast.error("Vaqt tugadi! Test avtomatik yakunlandi.", { duration: 5000 });
      handleSubmit(true);
    }
  }, [timeLeft, started, submitting]);

  // Anti-cheat: tab/window switch detection
  useEffect(() => {
    if (!started) return;

    const handleViolation = () => {
      if (submitting) return;
      violations.current += 1;
      
      if (violations.current === 1) {
        toast.error("OGOHLANTIRISH: Iltimos, test vaqtida boshqa oynaga o'tmang! Yana bir marta takrorlansa test yakunlanadi.", {
          duration: 6000,
          position: 'top-center',
          style: { background: '#f59e0b', color: '#fff', border: 'none' } // warning color
        });
      } else {
        toast.error("QOIDABUZARLIK! Oynani qayta tark etganingiz sababli test majburiy yakunlandi.", {
          duration: 5000,
          position: 'top-center'
        });
        handleSubmit(true);
      }
    };

    const onVisibility = () => { if (document.hidden) handleViolation(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [started, answers]);

  // 🎉 Milestone confetti: 25%, 50%, 75%, 100% javob berilganda
  useEffect(() => {
    if (!started || !test?.questions) return;
    const total = test.questions.length;
    const answered = Object.keys(answers).length;
    if (answered === 0) return;

    const milestone = Math.floor((answered / total) * 4) * 25;
    if (milestone > 0 && !milestonesFired.current.has(milestone)) {
      milestonesFired.current.add(milestone);
      confetti({
        particleCount: 35,
        spread: 50,
        origin: { y: 0.15, x: 0.5 },
        colors: ['#000', '#333', '#555', '#888'],
        scalar: 0.8
      });
      const msgs: Record<number, string> = {
        25: 'Yaxshi ketmoqdasiz! (25%)',
        50: 'Yarimiga yetdingiz! (50%)',
        75: 'Deyarli tugadi! (75%)',
        100: 'Barcha savollarga javob berdingiz!'
      };
      if (msgs[milestone]) toast.success(msgs[milestone], { duration: 2000, position: 'bottom-center' });
    }
  }, [answers, started, test]);

  const handleSelectOption = (option: string) => {
    setAnswers(prev => ({ ...prev, [currentQIndex]: option }));
  };

  // Klaviatura: A–E yoki 1–5 — variant tanlash, ←/→ — savollar orasida, F — belgi qo'yish
  useEffect(() => {
    if (!started || submitting || !test?.questions?.length) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const total = test.questions.length;
      const key = e.key.toLowerCase();
      const options: string[] = test.questions[currentQIndex]?.options || [];

      let optIdx = -1;
      if (/^[a-e]$/.test(key)) optIdx = key.charCodeAt(0) - 97;
      else if (/^[1-5]$/.test(key)) optIdx = Number(key) - 1;
      if (optIdx >= 0 && optIdx < options.length) {
        e.preventDefault();
        setAnswers(prev => ({ ...prev, [currentQIndex]: options[optIdx] }));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentQIndex(prev => Math.min(total - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentQIndex(prev => Math.max(0, prev - 1));
      } else if (key === 'f') {
        e.preventDefault();
        toggleFlag(currentQIndex);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, submitting, test, currentQIndex]);



  // Internet uzilganda navbatga qo'yilgan natija (aloqa tiklanishini kutmoqda)
  const [offlinePending, setOfflinePending] = useState<Record<string, any> | null>(null);

  // Server javobidan natija sahifasiga o'tish (oddiy test)
  const finishRegularSubmission = (submission: Record<string, any>, serverResult: SubmitResponse, toastId?: string | number) => {
    const hasKey = test.questions.some((q: any) => q.correctOption !== undefined && q.correctOption !== null);
    let score = serverResult.score ?? 0;
    let totalScore = serverResult.totalScore ?? test.questions.length;
    let questions: any[] = Array.isArray(serverResult.questions) ? serverResult.questions : test.questions;
    if (!Array.isArray(serverResult.correctness) && hasKey) {
      score = test.questions.filter((q: any, i: number) =>
        isAnswerCorrect(submission.answers?.[i], q.correctOption, q.options || [], q.correctAnswerText)
      ).length;
      totalScore = test.questions.length;
      questions = test.questions;
    }
    const resultPayload = { ...submission, score, totalScore, questions };

    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    localStorage.removeItem(SAVE_KEY);
    try { sessionStorage.setItem(`result_${submission.id}`, JSON.stringify(resultPayload)); } catch {}
    toast.success('Test muvaffaqiyatli yakunlandi!', toastId !== undefined ? { id: toastId } : undefined);
    navigate(`/online-tests/results/${submission.id}`, { state: { resultData: resultPayload } });
  };

  // Aloqa tiklanganda navbatdagi natijani yuborib, natija sahifasiga o'tamiz
  useEffect(() => {
    if (!offlinePending) return;
    const tryFlush = async () => {
      const sent = await flushPendingSubmissions();
      const serverResult = sent[offlinePending.id];
      if (serverResult) {
        setOfflinePending(null);
        finishRegularSubmission(offlinePending, serverResult);
      } else if (!hasPendingSubmission(offlinePending.id)) {
        // Server natijani rad etdi (masalan, test vaqti tugagan)
        setOfflinePending(null);
        setSubmitting(false);
        submitRef.current = false;
        toast.error("Natijani yuborib bo'lmadi: server uni qabul qilmadi.");
      }
    };
    window.addEventListener('online', tryFlush);
    const interval = setInterval(() => { if (navigator.onLine) tryFlush(); }, 15000);
    return () => {
      window.removeEventListener('online', tryFlush);
      clearInterval(interval);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlinePending]);

  // ✅ FIX: useCallback — handleSubmit har render'da qayta yaratilmaydi
  // Bu useEffect dependency'larida infinite loop xavfini yo'q qiladi
  const handleSubmit = useCallback(async (isForced = false) => {
    if (submitRef.current) return;
    // ✅ FIX: Ref'dan o'qiymiz — stale closure yo'q (ayniqsa forced submit'da muhim)
    const currentAnswers = answersRef.current;
    const currentName = studentNameRef.current;

    if (!isForced) {
      if (flagged.size > 0) {
        const list = [...flagged].sort((a, b) => a - b).map(i => i + 1).join(', ');
        const ok = window.confirm(`Siz ${list}-savol(lar)ga "keyin qaytaman" belgisini qo'ygansiz. Baribir yakunlaysizmi?`);
        if (!ok) return;
      }
      const answeredCount = Object.keys(currentAnswers).length;
      if (answeredCount < test.questions.length) {
        const ok = window.confirm(`${test.questions.length} ta savoldan faqat ${answeredCount} tasiga javob berdingiz. Baribir yakunlaysizmi?`);
        if (!ok) return;
      }
    }

    setSubmitting(true);
    submitRef.current = true;
    const toastId = toast.loading('Javoblaringiz tekshirilmoqda...');

    // Natijani serverga yuboradi (30s timeout, 3 urinish). Baholash SERVERDA bajariladi:
    // o'quvchi brauzeri to'g'ri javoblarni bilmaydi, server ball va har bir savol natijasini qaytaradi.
    const submitToServer = async (payload: Record<string, unknown>) => {
      let submitRes: Response | null = null;
      let lastErr: unknown = null;
      for (let retry = 0; retry <= 2; retry++) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 30000);
          submitRes = await fetch(`${API_URL}/online-test-results`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timeoutId);
          break; // Muvaffaqiyatli — loopdan chiqamiz
        } catch (retryErr: any) {
          lastErr = retryErr;
          if (retry < 2) {
            console.warn(`Submit urinish ${retry + 1} muvaffaqiyatsiz, qayta urinilmoqda...`);
            await new Promise(r => setTimeout(r, (retry + 1) * 2000));
          }
        }
      }
      if (!submitRes) throw lastErr || new Error('Server bilan aloqa o\'rnatilmadi');

      if (!submitRes.ok) {
        let errMsg = 'Server xatosi';
        try { const d = await submitRes.json(); errMsg = d.error || errMsg; } catch { errMsg = `Server xatosi (${submitRes.status})`; }
        throw new Error(errMsg);
      }
      return await submitRes.json() as {
        score?: number; totalScore?: number; correctness?: boolean[] | null; questions?: any[];
      };
    };

    // Faqat brauzerda saqlangan (lokal) diagnostika testlarida javoblar mijozda bo'ladi
    const hasLocalAnswerKey = test.questions.some((q: any) => q.correctOption !== undefined && q.correctOption !== null);
    const gradeLocally = () => test.questions.map((q: any, i: number) =>
      isAnswerCorrect(currentAnswers[i], q.correctOption, q.options || [], q.correctAnswerText)
    );

    // Diagnostic test path
    if (test.isDiagnostic || test.type === 'diagnostic') {
      try {
        const blueprint = test.questions.map((q: any, idx: number) => {
          const rawTopic = q.questionText
            ? q.questionText.replace(/<[^>]*>/g, '').trim()
            : (q.topic || `Savol #${idx + 1}`);
          return {
            id: q.blueprintId || q.id || idx + 1,
            topic: rawTopic.length > 75 ? rawTopic.substring(0, 75) + '...' : rawTopic,
            category: q.category || test.subject || 'Matematika',
            skill: q.skill || 'Tushunish',
            thinkingType: q.thinkingType || 'Analitik',
            difficulty: q.difficulty || "O'rta",
            timeEstimate: '1min'
          };
        });

        const resultId = Math.floor(100000 + Math.random() * 900000).toString();
        const pin = Math.floor(1000 + Math.random() * 9000).toString();

        // 1. Javoblarni serverga yuboramiz — server baholaydi va natijani o'qituvchi uchun saqlaydi
        let correctness: boolean[] | null = null;
        try {
          const serverResult = await submitToServer({
            id: resultId,
            testId,
            studentName: currentName + (isForced ? ' (Qoidabuzarlik)' : ''),
            answers: currentAnswers,
            questions: test.questions,
            testTitle: test.title,
            createdAt: new Date().toISOString()
          });
          correctness = Array.isArray(serverResult.correctness) ? serverResult.correctness : null;
        } catch (e) {
          // Lokal diagnostika testi bo'lsa — javoblar kaliti brauzerda bor, davom etamiz
          if (!hasLocalAnswerKey) throw e;
          console.error("Failed to sync diagnostic result to backend:", e);
        }
        if (!correctness) {
          if (!hasLocalAnswerKey) throw new Error('Server natijani baholamadi');
          correctness = gradeLocally();
        }

        const questionResults: Record<number, boolean> = {};
        blueprint.forEach((b: any, i: number) => {
          questionResults[b.id] = Boolean(correctness![i]);
        });

        const categories = [...new Set(blueprint.map((q: any) => q.category))] as string[];
        const scores: Record<string, number> = {};
        
        let globalEarned = 0;
        let globalMax = 0;

        categories.forEach(cat => {
          const qs = blueprint.filter((q: any) => q.category === cat);
          let earned = 0, max = 0;
          qs.forEach((q: any) => {
            const w = q.difficulty === 'Qiyin' ? 3 : q.difficulty === "O'rta" ? 2 : 1;
            max += w;
            if (questionResults[q.id]) earned += w;
          });
          scores[cat] = max > 0 ? Math.round((earned / max) * 100) : 0;
          globalEarned += earned;
          globalMax += max;
        });

        const totalScore = globalMax > 0 ? Math.round((globalEarned / globalMax) * 100) : 0;
        toast.loading('AI Diagnostik xulosa yaratilmoqda...', { id: toastId });
        const summaryResponse = await generateDiagnosticSummary(currentName, test.grade || '5', scores, questionResults, blueprint);

        // 2. Save for student's deep view (Summary sahifasi)
        await db.saveResult({
          id: resultId, pin, studentName: currentName, grade: test.grade || '5',
          blueprintSnapshot: blueprint, scores, totalScore, questionResults,
          aiSummaryText: summaryResponse.summary, aiAdviceText: summaryResponse.advice,
          aiRoadmap: summaryResponse.roadmap || undefined,
          createdAt: new Date().toISOString()
        });
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        localStorage.removeItem(SAVE_KEY);
        toast.success('Diagnostik natijangiz tayyor!', { id: toastId });
        navigate(`/summary/${resultId}`);
        return;
      } catch (err: any) {
        console.error(err);
        toast.error('Diagnostika yaratishda xatolik: ' + err.message, { id: toastId });
        setSubmitting(false);
        submitRef.current = false;
        return;
      }
    }

    // Regular test path
    const resultId = 'res_' + Date.now().toString();
    const submission = {
      id: resultId, testId,
      studentName: currentName + (isForced ? ' (Qoidabuzarlik)' : ''),
      answers: currentAnswers,
      questions: test.questions, testTitle: test.title,
      createdAt: new Date().toISOString()
    };

    try {
      const serverResult = await submitToServer(submission);
      finishRegularSubmission(submission, serverResult, toastId);
    } catch (error: any) {
      console.error(error);
      if (isNetworkError(error)) {
        // Internet yo'q — natija brauzerda saqlanadi va aloqa tiklanganda avtomatik yuboriladi
        queueSubmission(submission);
        setOfflinePending(submission);
        toast.warning("Internet aloqasi yo'q. Javoblaringiz saqlandi va aloqa tiklanishi bilan avtomatik yuboriladi.", { id: toastId, duration: 8000 });
        return;
      }
      toast.error(error.message || "Xatolik yuz berdi. Iltimos qayta urinib ko'ring.", { id: toastId });
      setSubmitting(false);
      submitRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test, studentName, answers, testId, navigate, SAVE_KEY, flagged]);

  // ─── Render States ────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen relative overflow-hidden flex flex-col justify-center items-center font-sans cursor-none">
        <MeshGradient />
        <div className="bg-[#fdfdfd] shadow-2xl p-12 rounded-[2rem] flex flex-col items-center relative z-10">
          <div className="w-6 h-6 border-2 border-black/10 border-t-black rounded-full animate-spin mb-4"></div>
          <p className="text-black font-semibold text-[10px] uppercase tracking-[0.3em]">Yuklanmoqda</p>
        </div>
      </div>
    );
  }

  if (timeStatus === 'early') {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-3 md:p-6 text-[#111111] cursor-none">
        <MeshGradient />
        <div className="bg-[#fdfdfd] shadow-2xl rounded-[2.5rem] p-12 max-w-sm w-full text-center relative z-10">
          <h1 className="text-xl font-medium text-black mb-2 tracking-tight">Test hali ochilmagan</h1>
          <p className="text-gray-500 text-sm mb-8 leading-relaxed">
            Ushbu test <strong>{formatDateTime(test.startTime)}</strong> sanasida ochiladi.
          </p>
          <button onClick={() => navigate('/online-tests')} className="text-[10px] font-bold uppercase tracking-[0.2em] text-black border-b border-black pb-1 hover:text-gray-500 transition-colors">
            Ortga qaytish
          </button>
        </div>
      </div>
    );
  }

  if (timeStatus === 'closed') {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-3 md:p-6 text-[#111111] cursor-none">
        <MeshGradient />
        <div className="bg-[#fdfdfd] shadow-2xl rounded-[2.5rem] p-12 max-w-sm w-full text-center relative z-10">
          <AlertTriangle className="mx-auto text-black mb-6" size={40} strokeWidth={1.5} />
          <h1 className="text-xl font-medium text-black mb-2 tracking-tight">Test yopilgan</h1>
          <p className="text-gray-500 text-sm mb-8 leading-relaxed">Ushbu test qabul qilishni to'xtatgan.</p>
          <button onClick={() => navigate('/online-tests')} className="text-[10px] font-bold uppercase tracking-[0.2em] text-black border-b border-black pb-1 hover:text-gray-500 transition-colors">
            Ortga qaytish
          </button>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-3 md:p-6 font-sans text-[#111111] selection:bg-black selection:text-white cursor-none">
        <MeshGradient />
        <motion.div
          className="hidden md:block fixed top-0 left-0 w-16 h-16 rounded-full bg-white mix-blend-difference pointer-events-none z-[9999]"
          animate={{ x: mousePosition.x - 32, y: mousePosition.y - 32, scale: isHovering ? 1.5 : 1 }}
          transition={{ type: "spring", stiffness: 150, damping: 15, mass: 0.1 }}
        />
        <div className="bg-white/60 backdrop-blur-xl border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-5 md:p-10 rounded-2xl md:rounded-[2rem] max-w-lg w-full relative z-10">
          <button onClick={() => navigate('/online-tests')} onMouseEnter={() => setIsHovering(true)} onMouseLeave={() => setIsHovering(false)}
            className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500 hover:text-black transition-colors mb-10">
            <ArrowLeft size={14} /> Ortga
          </button>
          <h1 className="text-3xl font-medium text-black mb-4 tracking-tight leading-tight">{test.title}</h1>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-gray-600 mb-8">
            <span className="px-2 py-1 bg-white/50 border border-white/50 rounded-md">{test.subject}</span>
            <span aria-hidden="true" className="text-black/30">•</span>
            <span>{test.questions.length} savol</span>
            {Number(test.durationMinutes) > 0 && (
              <>
                <span aria-hidden="true" className="text-black/30">•</span>
                <span>{test.durationMinutes} daqiqa</span>
              </>
            )}
          </div>
          <div className="bg-white/40 border border-white/50 rounded-xl p-5 mb-8 text-xs text-gray-600 leading-relaxed shadow-sm">
            <strong className="text-black block mb-2 text-xs font-semibold">Test davomida</strong>
            Test tugaguncha shu oynada qoling. Boshqa oyna yoki ilovaga o'tish qayd etiladi.
          </div>
          <div className="space-y-6">
            {savedProgress ? (
              <div className="p-5 bg-amber-50 border border-amber-200 rounded-xl mb-6 shadow-sm">
                <div className="flex items-start gap-3 mb-4">
                  <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                  <div>
                    <p className="text-sm font-semibold text-amber-900 mb-1">Chala qoldirilgan test topildi</p>
                    <p className="text-xs text-amber-700 leading-relaxed">
                      <strong>{savedProgress.studentName}</strong> ushbu testni{' '}
                      <strong>{Object.keys(savedProgress.answers).length}/{savedProgress.shuffledQuestions.length}</strong> savolda to'xtatgan.
                      {savedProgress.timeLeft && savedProgress.timeLeft > 0 ? ` Qolgan vaqt: ${Math.floor(savedProgress.timeLeft/60).toString().padStart(2,'0')}:${(savedProgress.timeLeft%60).toString().padStart(2,'0')}.` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                   <button onClick={handleResume} className="flex-1 bg-amber-600 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-amber-700 active:scale-95 transition-all">
                     Davom ettirish ({savedProgress.studentName})
                   </button>
                   <button onClick={handleClearAndRestart} className="flex-1 bg-white border border-amber-300 text-amber-800 py-3 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-amber-50 active:scale-95 transition-all">
                     Tozalash — Men boshlayman
                   </button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="taketest-field-1" className="block text-[10px] font-bold text-gray-600 uppercase tracking-[0.2em] mb-3">To'liq ismingizni kiriting</label>
                  <input id="taketest-field-1" type="text" value={studentName} onChange={e => setStudentName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleStart()}
                    onMouseEnter={() => setIsHovering(true)} onMouseLeave={() => setIsHovering(false)}
                    className="w-full px-5 py-4 bg-white/50 border border-white/50 rounded-xl text-sm placeholder-gray-400 focus:outline-none focus:bg-white/80 focus:border-black/20 transition-colors shadow-sm"
                    placeholder="Masalan: Aliyev Vali" autoFocus />
                </div>
                <div className="flex flex-col sm:flex-row gap-3 items-center justify-center w-full">
                  <MagicButton
                    onClick={handleStart}
                    label="Yolg'iz Boshlash"
                    className="w-full sm:w-auto"
                  />
                  {!test.isDiagnostic && (
                    <MagicButton
                      onClick={() => {
                        if (!studentName.trim()) {
                          toast.error("Iltimos, avval ismingizni kiriting!");
                          return;
                        }
                        navigate('/duel', { state: { testId, title: test.title, isCreator: true, studentName } });
                      }}
                      label="Duel yaratish (1v1)"
                      icon={<Swords />}
                      variant="danger"
                      className="w-full sm:w-auto"
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ─── Active Test UI (Vercel Light Compact - Commit 4cd7208) ───────────────

  const currentQ = test.questions[currentQIndex];
  const progress = ((currentQIndex + 1) / test.questions.length) * 100;

  return (
    <div
      className="min-h-screen bg-white text-zinc-900 font-sans flex flex-col select-none selection:bg-zinc-200 selection:text-black"
      onCopy={e => e.preventDefault()}
      onCut={e => e.preventDefault()}
      onPaste={e => e.preventDefault()}
      onContextMenu={e => e.preventDefault()}
    >
      {offlinePending && (
        <div className="fixed inset-0 z-50 bg-white/90 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="max-w-sm text-center">
            <Loader2 className="mx-auto mb-4 animate-spin text-zinc-500" size={32} />
            <h2 className="text-lg font-semibold text-zinc-900 mb-2">Internet aloqasi kutilmoqda</h2>
            <p className="text-sm text-zinc-500 leading-relaxed">
              Javoblaringiz saqlandi. Aloqa tiklanishi bilan ular avtomatik yuboriladi — sahifani yopmang.
              Yopsangiz ham, saytni keyingi safar ochganingizda yuboriladi.
            </p>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      <div className="h-[2px] w-full bg-zinc-100">
        <div
          className="h-full bg-zinc-900 transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Header */}
      <header className="border-b border-zinc-200 px-6 h-14 flex items-center justify-between sticky top-0 bg-white z-10">
        <div className="flex flex-col">
          <h2 className="text-xs font-semibold text-zinc-900 leading-tight">{test.title}</h2>
          <p className="text-[10px] font-medium text-zinc-500 uppercase tracking-wide">{studentName}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-1.5 px-2 py-1 bg-zinc-50 text-zinc-600 rounded-md border border-zinc-200 text-[10px] font-bold uppercase tracking-wider">
            <AlertTriangle size={10} /> Oynani tark etmang
          </div>
          {timeLeft !== null && (
            <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-bold font-mono tracking-wider border ${
              timeLeft <= 60 ? 'bg-red-50 text-red-600 border-red-200 animate-pulse' : 'bg-zinc-50 text-zinc-900 border-zinc-200'
            }`}>
              <TimerRing timeLeft={timeLeft} totalTime={totalTimeRef.current || timeLeft} />
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-8 flex flex-col lg:flex-row gap-6 md:gap-10">

        {/* Question Palette Sidebar */}
        <div className="lg:w-64 shrink-0 order-2 lg:order-1">
          <div className="bg-white border border-zinc-200 rounded-md p-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between mb-3 border-b border-zinc-100 pb-2">
              <h3 className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">Savollar</h3>
              <span className="text-[10px] font-bold text-zinc-500">{Object.keys(answers).length} / {test.questions.length}</span>
            </div>
            {flagged.size > 0 && (
              <p className="mb-2 text-[10px] font-semibold text-amber-700 flex items-center gap-1">
                <Flag size={10} /> Belgilangan: {[...flagged].sort((a, b) => a - b).map(i => i + 1).join(', ')}
              </p>
            )}

            <div className="grid grid-cols-5 gap-1 md:gap-1.5">
              {test.questions.map((_: any, idx: number) => {
                const isAnswered = answers[idx] !== undefined;
                const isCurrent = idx === currentQIndex;
                const isFlagged = flagged.has(idx);

                let btnClass = "relative w-full aspect-square rounded text-[11px] font-semibold transition-all flex items-center justify-center border cursor-pointer ";
                if (isCurrent) {
                  btnClass += "border-zinc-900 bg-zinc-900 text-white";
                } else if (isAnswered) {
                  btnClass += "border-zinc-900 bg-zinc-50 text-zinc-900";
                } else {
                  btnClass += "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-400";
                }

                return (
                  <button
                    key={idx}
                    onClick={() => setCurrentQIndex(idx)}
                    className={btnClass}
                  >
                    {idx + 1}
                    {isFlagged && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white" aria-label="Belgilangan" />}
                  </button>
                );
              })}
            </div>
            <p className="hidden md:block mt-3 pt-3 border-t border-zinc-100 text-[10px] leading-relaxed text-zinc-500">
              Klaviatura: <b>A–D</b> javob, <b>←</b> <b>→</b> savollar, <b>F</b> belgi
            </p>
          </div>
        </div>

        {/* Question Area */}
        <div className="flex-1 flex flex-col max-w-2xl order-1 lg:order-2 lg:pt-4">
          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                {currentQIndex + 1}-Savol
              </span>
              <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleFlag(currentQIndex)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  flagged.has(currentQIndex)
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 hover:text-black'
                }`}
                title="Keyin qaytish uchun belgilash (F)"
              >
                <Flag size={14} />
                <span className="hidden sm:inline text-[10px] font-semibold">{flagged.has(currentQIndex) ? 'Belgilangan' : 'Keyin qaytaman'}</span>
              </button>
              <button
                type="button"
                onClick={cycleFontScale}
                className="px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1 transition-all cursor-pointer bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 hover:text-black"
                title="Shrift kattaligi"
              >
                <Type size={14} />
                <span className="text-[10px] font-semibold uppercase">{fontScale === 'sm' ? 'A-' : fontScale === 'lg' ? 'A+' : 'A'}</span>
              </button>
              <button
                type="button"
                onClick={toggleSpeakCurrentQuestion}
                className={`px-2.5 py-1 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  isSpeaking
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm animate-pulse'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50 hover:text-black'
                }`}
                title="Savolni ovozli o'qish"
              >
                {isSpeaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
                <span className="hidden sm:inline text-[10px] font-semibold">{isSpeaking ? "To'xtatish" : "Ovozli o'qish"}</span>
              </button>
              </div>
            </div>
            <h3 className={`${questionTextClass} font-medium text-zinc-900 leading-relaxed`}>
              <FormattedText content={currentQ.questionText} />
            </h3>
          </div>

          <div className="space-y-2">
            {currentQ.options.map((opt: string, i: number) => {
              const isSelected = answers[currentQIndex] === opt;
              return (
                <button
                  key={i}
                  onClick={() => handleSelectOption(opt)}
                  className={`w-full text-left px-4 py-3 rounded-md border ${optionTextClass} transition-all flex items-center gap-3 group cursor-pointer ${
                    isSelected 
                      ? 'border-zinc-900 bg-zinc-50/50' 
                      : 'border-zinc-200 bg-white hover:border-zinc-400'
                  }`}
                >
                  <div className={`w-6 h-6 shrink-0 rounded-full border flex items-center justify-center text-[11px] font-bold transition-colors ${
                    isSelected ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300 text-zinc-500 group-hover:border-zinc-400'
                  }`}>
                    {String.fromCharCode(65 + i)}
                  </div>
                  <span className={`flex-1 ${isSelected ? 'font-medium text-zinc-900' : 'text-zinc-700'}`}>
                    <FormattedText content={opt} />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Footer Navigation */}
          <div className="mt-12 flex items-center justify-between pt-4 border-t border-zinc-100">
            <button
              onClick={() => setCurrentQIndex(prev => Math.max(0, prev - 1))}
              disabled={currentQIndex === 0}
              className="px-4 py-3 md:py-1.5 min-h-[44px] text-xs font-semibold uppercase tracking-wider text-zinc-500 disabled:opacity-30 hover:text-zinc-900 transition-colors cursor-pointer"
            >
              Oldingi
            </button>

            {currentQIndex < test.questions.length - 1 ? (
              <button
                onClick={() => setCurrentQIndex(prev => prev + 1)}
                className="px-5 py-3 md:py-2 min-h-[44px] bg-zinc-100 border border-zinc-200 text-zinc-900 rounded-md text-xs font-semibold uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Keyingi
              </button>
            ) : (
              <button
                onClick={() => handleSubmit(false)}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-3 md:py-2 min-h-[44px] bg-zinc-900 text-white rounded-md text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-70"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
                {submitting ? 'Yuborilmoqda...' : 'Yakunlash'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}



