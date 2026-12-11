import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Loader2, ArrowLeft, BrainCircuit, CheckCircle2, XCircle, Award, Sparkles, RotateCcw } from 'lucide-react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import FormattedText from '../../components/FormattedText';
import MeshGradient from '../../components/ui/MeshGradient';
import MistakeExplainerModal from '../../components/MistakeExplainerModal';
import { generateCertificatePrintWindow } from '../../lib/certificatePdfGenerator';
// ✅ 11. DRY: isAnswerCorrect umumiy moduldan import qilinadi — takrorlanmaydi
import { isAnswerCorrect, isEqual } from '../../utils/scoring';
import PenMark from '../../components/ui/PenMark';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function getScoreLabel(pct: number) {
  if (pct >= 90) return { text: 'Mukammal! 🎉', color: 'text-emerald-700' };
  if (pct >= 70) return { text: "A'lo natija! ✨", color: 'text-blue-600' };
  if (pct >= 50) return { text: 'Yaxshi! 👍', color: 'text-amber-700' };
  return { text: "Harakat qiling! 💪", color: 'text-rose-500' };
}

function formatStudentName(name: string) {
  if (!name) return "O'quvchi";
  return name.charAt(0).toUpperCase() + name.slice(1);
}


export default function TestResultView() {
  const { resultId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [result, setResult] = useState<any>(() => {
    if (location.state?.resultData) return location.state.resultData;
    if (resultId) {
      const cached = sessionStorage.getItem(`result_${resultId}`);
      if (cached) { try { return JSON.parse(cached); } catch {} }
    }
    return null;
  });

  const [test, setTest] = useState<any>(() => {
    if (location.state?.resultData?.questions) {
      return { title: location.state.resultData.testTitle || 'Onlayn Test', questions: location.state.resultData.questions };
    }
    if (resultId) {
      const cached = sessionStorage.getItem(`result_${resultId}`);
      if (cached) {
        try {
          const p = JSON.parse(cached);
          if (p.questions) return { title: p.testTitle || 'Onlayn Test', questions: p.questions };
        } catch {}
      }
    }
    return null;
  });

  const [loading, setLoading] = useState(!result);
  const [displayedScore, setDisplayedScore] = useState(0);
  // ✅ 15. Xato holati — foydalanuvchiga ko'rsatish uchun
  const [fetchError, setFetchError] = useState<string | null>(null);
  const confettiFired = useRef(false);
  
  // ✅ AI Feedback Polling uchun
  const DEFAULT_FEEDBACK = "Natijangiz saqlandi! AI batafsil tavsiyalarni tayyorlayapti, natijangizni yangilasangiz ko'rishingiz mumkin.";
  const pollCountRef = useRef(0);

  // AI Mistake Explainer state
  const [selectedMistakeQuestion, setSelectedMistakeQuestion] = useState<{
    questionText: string;
    options?: string[];
    studentAnswer?: string;
    correctAnswer?: string;
    subject?: string;
    grade?: string;
  } | null>(null);

  useEffect(() => {
    // ✅ FIX: Agar result allaqachon mavjud bo'lsa (location.state yoki sessionStorage) —
    // sahifa darhol ochiladi. fetchResult faqat background'da yangilanish uchun ishga tushadi.
    // Bu "uzoq kutish" muammosini butunlay bartaraf etadi.
    if (result) {
      setLoading(false);
      // Background'da serverdan yangilangan ma'lumot (masalan aiFeedback) olish
      fetchResultInBackground();
    } else {
      fetchResult();
    }
  }, [resultId]);

  // ── Animated score counter (0 → target in ~1.2s) ─────────────────────────
  useEffect(() => {
    if (!result) return;
    const target = Math.round((result.score / (result.totalScore || 1)) * 100);
    // Harakatni kamaytirish yoqilgan bo'lsa — sanoqsiz, yakuniy natija darhol
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplayedScore(target);
      return;
    }
    let current = 0;
    const totalFrames = 60;
    const inc = target / totalFrames;
    const timer = setInterval(() => {
      current += inc;
      if (current >= target) { setDisplayedScore(target); clearInterval(timer); }
      else setDisplayedScore(Math.floor(current));
    }, 20);
    return () => clearInterval(timer);
  }, [result]);

  // ── Score-based confetti ──────────────────────────────────────────────────
  useEffect(() => {
    if (!result || confettiFired.current) return;
    confettiFired.current = true;
    const pct = Math.round((result.score / (result.totalScore || 1)) * 100);
    if (pct >= 90) {
      confetti({ particleCount: 200, spread: 100, origin: { y: 0.5 }, colors: ['#1F3A93', '#C8312B', '#1E7A46'], disableForReducedMotion: true });
      setTimeout(() => confetti({ particleCount: 80, spread: 120, origin: { y: 0.4, x: 0.15 }, colors: ['#1F3A93', '#C8312B'], disableForReducedMotion: true }), 500);
      setTimeout(() => confetti({ particleCount: 80, spread: 120, origin: { y: 0.4, x: 0.85 }, colors: ['#1F3A93', '#C8312B'], disableForReducedMotion: true }), 900);
    } else if (pct >= 70) {
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 }, colors: ['#1F3A93', '#C8312B', '#1E7A46'], disableForReducedMotion: true });
    }
  }, [result]);

  // Background fetch: result mavjud, lekin serverdan yangilangan ma'lumot (aiFeedback) olamiz
  const fetchResultInBackground = async () => {
    if (!resultId) return;
    try {
      let res = await fetch(`${API_URL}/online-test-results/${resultId}`);
      if (!res.ok) res = await fetch(`${API_URL}/results/${resultId}`);
      if (res.ok) {
        const data = await res.json();
        // Faqat yangi ma'lumotlarni birlashtir — mavjud state ni o'chirib yuborma
        setResult((prev: any) => ({ ...prev, ...data }));
        if (data.questions && data.questions.length > 0) {
          setTest({ title: data.testTitle || 'Onlayn Test', questions: data.questions });
        }
        
        // ✅ POLLING LOGIC: Agar kutish matnida bo'lsa, fonda yana tekshiramiz
        if ((!data.aiFeedback || data.aiFeedback === DEFAULT_FEEDBACK) && pollCountRef.current < 5) {
          pollCountRef.current += 1;
          setTimeout(fetchResultInBackground, 3000); // 3 soniyadan so'ng yana
        }
      }
    } catch {
      // Background fetch xatosi — foydalanuvchiga ko'rsatilmaydi, mavjud ma'lumot qoladi
    }
  };

  const fetchResult = async (retryCount = 0) => {
    try {
      let res = await fetch(`${API_URL}/online-test-results/${resultId}`);
      if (!res.ok) {
        res = await fetch(`${API_URL}/results/${resultId}`);

      }
      if (res.ok) {
        const data = await res.json();
        setResult(data);
        let testData = null;
        if (data.questions && data.questions.length > 0) {
          testData = { title: data.testTitle || 'Onlayn Test', questions: data.questions };
        } else if (data.testId) {
          try {
            const tr = await fetch(`${API_URL}/online-tests/${data.testId}`);
            if (tr.ok) testData = await tr.json();
          } catch (e) { console.warn("Test fetch failed", e); }
        } else if (data.blueprintSnapshot && data.blueprintSnapshot.length > 0) {
          testData = {
            title: data.grade ? `${data.grade}-sinf Diagnostikasi` : 'Diagnostika',
            questions: data.blueprintSnapshot.map((b: any) => ({
              questionText: b.topic,
              subtopic: b.category,
              correctOption: 'A',
              options: ['A', 'B', 'C', 'D']
            }))
          };
        }
        setTest(testData);

        // ✅ POLLING LOGIC:
        if ((!data.aiFeedback || data.aiFeedback === DEFAULT_FEEDBACK) && pollCountRef.current < 5) {
          pollCountRef.current += 1;
          setTimeout(fetchResultInBackground, 3000);
        }
      } else if (retryCount < 2) {
        setTimeout(() => fetchResult(retryCount + 1), 800);
        return;
      }
    } catch (error: any) {
      console.error(error);
      setFetchError(error.message || 'Xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  };


  if (loading && !result) return (
    <div className="min-h-screen relative overflow-hidden bg-[#fdfdfd] flex items-center justify-center">
      <MeshGradient />
      <Loader2 className="animate-spin text-gray-500 relative z-10" size={32} />
    </div>
  );

  // ✅ 15. Foydalanuvchiga xatoni aniq ko'rsatish
  if (fetchError && !result) return (
    <div className="min-h-screen relative overflow-hidden bg-[#fdfdfd] flex flex-col items-center justify-center text-[#111111]">
      <MeshGradient />
      <div className="bg-red-50 backdrop-blur-xl border border-red-200 shadow-md p-4 md:p-8 rounded-2xl relative z-10 text-center">
        <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h2 className="text-xl font-medium mb-2 text-red-700">Xatolik yuz berdi</h2>
        <p className="text-red-600 mb-4">{fetchError}</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
          Qayta urinish
        </button>
      </div>
    </div>
  );

  if (!result) return (
    <div className="min-h-screen relative overflow-hidden bg-[#fdfdfd] flex flex-col items-center justify-center text-[#111111]">
      <MeshGradient />
      <div className="bg-white/60 backdrop-blur-xl border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-4 md:p-8 rounded-2xl relative z-10 text-center">
        <h2 className="text-xl font-medium mb-4 text-black">Natija topilmadi</h2>
        <button onClick={() => navigate('/online-tests')} className="text-sm font-medium hover:underline text-gray-500 hover:text-black">
          Dashboard'ga qaytish
        </button>
      </div>
    </div>
  );

  const activeTest = test || (result?.questions ? { title: result.testTitle || 'Onlayn Test', questions: result.questions } : { title: result?.testTitle || 'Onlayn Test', questions: [] });
  const percentage = Math.round((result.score / (result.totalScore || 1)) * 100);
  const scoreLabel = getScoreLabel(percentage);

  // ── Smart topic inference for questions without subtopic ────────────────────
  // Eski testlarda subtopic yo'q → question matnidan mavzuni aqlli aniqlaymiz.
  // Priority: q.subtopic (server set) > q.topic > keyword inference > 'Umumiy'
  const knownTopicPatterns: [RegExp, string][] = [
    [/<[a-zA-Z]|html\s|<\/|teg\s|<a\s|<p[>\s]|<ul|<ol|<li|<div|<body|<head|<form|<img|<table|<style|<link\s|havola\s|hujjat.*tuzilma/i, 'HTML'],
    [/css\s|style=|stylesheet|background-|font-size|color:\s|border:|margin:|padding:|\.css/i, 'CSS'],
    [/excel|katakcha|=max\(|=min\(|=sum\(|=avg\(|=count|=large|funksiya.*diapazon|formula\s.*beradi|a\d.*katakcha/i, 'Excel'],
    [/word\s*dastur|insert\s*→|rasm\s*qo[ʻ'']sh|font.*paragraph|layout.*margin|design.*theme/i, 'MS Word'],
    [/ctrl\s*\+|tezkor\s*tugma|klaviatura|barcha\s*element.*tanla|windows.*tugma/i, 'Kompyuter'],
    [/javascript|js\s|function\s|const\s|let\s|var\s|console\.|dom\.|addevent/i, 'JavaScript'],
    [/python|print\(|def\s|import\s|list\[|dict\{|tuple/i, 'Python'],
    [/sql|select\s|from\s|where\s|join\s|insert\s+into|create\s+table/i, 'SQL'],
  ];

  function inferSubtopic(q: any): string {
    // 1. Serverdan kelgan subtopic — eng ishonchli
    if (q.subtopic && q.subtopic !== 'Umumiy') return q.subtopic;
    // 2. topic maydoni
    if (q.topic && q.topic !== 'Umumiy') return q.topic;
    // 3. Keyword-based inference
    const text = (q.questionText || '') + ' ' + (q.options || []).join(' ');
    for (const [pattern, label] of knownTopicPatterns) {
      if (pattern.test(text)) return label;
    }
    return 'Umumiy';
  }

  // Topic data — aqlli inference bilan
  const topicStats: Record<string, { total: number; correct: number }> = {};
  (activeTest?.questions || []).forEach((q: any, i: number) => {
    const topic = inferSubtopic(q);
    if (!topicStats[topic]) topicStats[topic] = { total: 0, correct: 0 };
    topicStats[topic].total += 1;
    if (isAnswerCorrect((result.answers || {})[i], q.correctOption, q.options || [])) topicStats[topic].correct += 1;
  });
  const chartData = Object.keys(topicStats)
    .map(topic => ({
      subject: topic,
      Olashtirish: Math.round((topicStats[topic].correct / (topicStats[topic].total || 1)) * 100),
      total: topicStats[topic].total,
      correct: topicStats[topic].correct,
    }))
    .sort((a, b) => a.Olashtirish - b.Olashtirish); // Zaifdan kuchligacha — kamchiliklar birinchi

  return (
    <div className="min-h-screen relative overflow-x-hidden font-sans pb-20 bg-[#fdfdfd] text-[#111111]">
      <MeshGradient />
      <div className="max-w-7xl mx-auto px-3 md:px-6 py-6 md:py-12 relative z-10">

        <button onClick={() => navigate('/online-tests')} className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 transition-colors mb-10">
          <ArrowLeft size={16} /> Dashboard
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">

          {/* ── Main Info Card ── */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-2 bg-white/60 backdrop-blur-xl rounded-[2rem] border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-4 md:p-8 flex flex-col h-full"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 border-b border-black/10 pb-8 mb-8">
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-500 mb-1">{activeTest?.title || 'Onlayn Test'}</p>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-gray-900 mb-2">
                  {formatStudentName(result.studentName)} Natijalari
                </h1>
                {/* Score label — appears after counter finishes */}
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.4, duration: 0.4 }}
                  className={`text-lg font-bold ${scoreLabel.color}`}
                >
                  {scoreLabel.text}
                </motion.p>
              </div>

              {/* Animated Score Badge */}
              <div className="flex items-center gap-4 bg-white/60 backdrop-blur-md px-6 py-4 rounded-2xl border border-black/5 shadow-sm">
                <div className="text-center">
                  <motion.span
                    className="block text-3xl font-bold text-black tabular-nums"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.2 }}
                  >
                    <PenMark good={percentage >= 70}>{displayedScore}%</PenMark>
                  </motion.span>
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Foiz</span>
                </div>
                <div className="w-px h-10 bg-gray-200 mx-2"></div>
                <div className="text-center">
                  <span className="block text-xl font-bold text-gray-800">{result.score} / {result.totalScore}</span>
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">To'g'ri</span>
                </div>
              </div>
            </div>

            {/* AI Feedback */}
            <div className="flex-1 flex flex-col justify-end">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 mb-3">
                <BrainCircuit size={16} className="text-gray-500" /> AI Xulosasi
              </h3>
              <p className="text-gray-600 text-sm md:text-base leading-relaxed whitespace-pre-wrap bg-blue-50/50 p-5 rounded-xl border border-blue-100 h-full">
                {result.aiFeedback || "Natijangiz saqlandi! AI batafsil tavsiyalarni shakllantirmoqda..."}
              </p>
            </div>
          </motion.div>

          {/* ── Chart Card ── */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-1 bg-white rounded-2xl border border-gray-200 shadow-sm p-5 md:p-8 flex flex-col h-[500px]"
          >
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Mavzular Tahlili</h3>
            <p className="text-xs text-gray-500 mb-6 shrink-0">Qaysi sohalarda kamchiliklar borligini aniqlang</p>
            
            <div className="flex-1 w-full overflow-y-auto pr-2 space-y-6 custom-scrollbar">
              {chartData.length === 0 ? (
                <p className="text-sm text-gray-500 italic">Ma'lumot yo'q</p>
              ) : (
                chartData.map((entry, index) => {
                  const color = entry.Olashtirish < 50 ? 'bg-red-500' : entry.Olashtirish < 80 ? 'bg-yellow-500' : 'bg-green-500';
                  const textColor = entry.Olashtirish < 50 ? 'text-red-600' : entry.Olashtirish < 80 ? 'text-amber-700' : 'text-green-600';
                  return (
                    <div key={index} className="flex flex-col gap-1.5">
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-sm font-medium text-gray-800 leading-tight truncate">{entry.subject}</span>
                        <span className={`text-xs font-bold shrink-0 ${textColor}`}>
                          {entry.correct}/{entry.total} · {entry.Olashtirish}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${entry.Olashtirish}%` }}
                          transition={{ duration: 1, delay: 0.15 + index * 0.08, ease: 'easeOut' }}
                          className={`h-full rounded-full ${color}`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500"></span> Yomon</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-yellow-500"></span> O'rtacha</div>
              <div className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500"></span> Yaxshi</div>
            </div>
          </motion.div>
        </div>

        {/* ── Executive Certificate Achievement Banner ── */}
        {displayedScore >= 70 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mb-10 p-6 md:p-7 bg-gradient-to-r from-neutral-900 via-neutral-800 to-black rounded-3xl shadow-xl border border-neutral-700/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-white relative overflow-hidden"
          >
            <div className="absolute -right-12 -top-12 w-48 h-48 bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />
            
            <div className="flex items-center gap-4 relative z-10">
              <div className="w-13 h-13 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0 shadow-inner">
                <Award className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h4 className="font-bold text-base md:text-lg text-white tracking-tight">Muvaffaqiyat Sertifikati</h4>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 uppercase tracking-wider">
                    {displayedScore >= 90 ? "A'lo daraja" : "Tasdiqlangan"}
                  </span>
                </div>
                <p className="text-xs md:text-sm text-neutral-400 mt-1 max-w-xl leading-relaxed">
                  {formatStudentName(result.studentName)} ushbu testdan muvaffaqiyatli o'tdi. Rasmiy tasdiqlangan, QR-kodli A4 sertifikat tayyor.
                </p>
              </div>
            </div>

            <button
              onClick={() => generateCertificatePrintWindow({
                resultId: result.id || resultId || 'cert',
                studentName: result.studentName,
                testTitle: activeTest?.title || result.testTitle || 'Onlayn Test',
                score: result.score,
                totalScore: result.totalScore,
                grade: result.grade,
                date: result.createdAt,
              })}
              className="w-full sm:w-auto px-6 py-3.5 bg-white hover:bg-neutral-100 text-neutral-950 font-bold text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer relative z-10 active:scale-95"
            >
              <Award size={16} /> Sertifikatni yuklab olish
            </button>
          </motion.div>
        )}

        {/* ── Xatolar ustida ishlash ── */}
        {(() => {
          const qs: any[] = activeTest?.questions || [];
          const wrong = qs
            .map((q: any, i: number) => ({ q, ans: (result.answers || {})[i] }))
            .filter(({ q, ans }) => (q.correctOption || q.correctAnswerText) && !isAnswerCorrect(ans, q.correctOption, q.options || [], q.correctAnswerText))
            .map(({ q, ans }) => ({
              questionText: q.questionText,
              options: q.options || [],
              correctOption: q.correctOption,
              correctAnswerText: q.correctAnswerText,
              studentAnswer: ans,
            }));
          if (wrong.length === 0 || !Array.isArray(wrong[0].options) || wrong[0].options.length === 0) return null;
          return (
            <div className="mt-10 p-5 md:p-6 rounded-3xl border border-black/10 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h4 className="font-semibold text-gray-900">Xatolar ustida ishlash</h4>
                <p className="text-sm text-gray-500 mt-1">{wrong.length} ta xato qilingan savolni qayta ishlab, mavzuni mustahkamlang.</p>
              </div>
              <button
                onClick={() => navigate('/online-tests/practice', {
                  state: { title: activeTest?.title || result.testTitle || 'Test', backTo: `/online-tests/results/${resultId}`, questions: wrong },
                })}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
              >
                <RotateCcw size={15} /> Mashqni boshlash
              </button>
            </div>
          );
        })()}

        {/* ── Staggered Question Results ── */}
        {(activeTest?.questions || []).length > 0 && (
          <div className="mt-12">
            <h2 className="text-lg font-semibold text-gray-900 mb-6">Savollar Bo'yicha Natijalar</h2>
            <motion.div
              className="grid grid-cols-1 md:grid-cols-2 gap-6"
              initial="hidden"
              animate="visible"
              variants={{ visible: { transition: { staggerChildren: 0.045, delayChildren: 0.25 } } }}
            >
              {(activeTest?.questions || []).map((q: any, i: number) => {
                const studentAns = (result.answers || {})[i];
                // correctAnswerText mavjud bo'lsa — eng ishonchli taqqoslash
                const isCorrect = isAnswerCorrect(studentAns, q.correctOption, q.options || [], q.correctAnswerText);

                return (
                  <motion.div
                    key={i}
                    variants={{
                      hidden: { opacity: 0, y: 18 },
                      visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 130, damping: 22 } }
                    }}
                    className={`bg-white p-4 md:p-6 rounded-xl border shadow-sm flex flex-col ${
                      isCorrect ? 'border-green-100' : 'border-red-100'
                    }`}
                  >
                    <div className="flex gap-4 items-start mb-4">
                      <motion.div
                        className="mt-0.5 shrink-0"
                        initial={{ scale: 0, rotate: -30 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 350, damping: 18, delay: 0.1 + i * 0.04 }}
                      >
                        {isCorrect
                          ? <CheckCircle2 className="text-green-500" size={20} />
                          : <XCircle className="text-red-600" size={20} />
                        }
                      </motion.div>
                      <div>
                        <span className="text-xs font-bold tracking-wider uppercase text-gray-500 mb-1 block">
                          {q.subtopic || 'Umumiy'}
                        </span>
                        <h4 className="text-base font-sans font-medium text-gray-900 leading-snug">
                          {i + 1}. <FormattedText content={q.questionText} />
                        </h4>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-auto pl-9">
                      {(q.options || []).map((opt: string, oIndex: number) => {
                        // 1. O'quvchi aynan shu variantni tanlaganmi?
                        let isStudentChoice = false;
                        if (studentAns !== undefined) {
                          // Handle OMR object case: { q: 1, ans: 'A' }
                          let extractedAns = studentAns;
                          if (typeof studentAns === 'object' && studentAns !== null) {
                            extractedAns = studentAns.ans || '';
                          }
                          const sAns = String(extractedAns).trim().toLowerCase();
                          
                          // Agar javob a, b, c, d shaklida saqlangan bo'lsa
                          if (['a', 'b', 'c', 'd', 'e'].includes(sAns)) {
                            const choiceIndex = ['a', 'b', 'c', 'd', 'e'].indexOf(sAns);
                            if (choiceIndex === oIndex) isStudentChoice = true;
                          }
                          // To'liq matn sifatida saqlangan bo'lsa
                          if (!isStudentChoice) {
                            isStudentChoice = isEqual(String(extractedAns), String(opt));
                          }
                        }

                        // 2. Bu variant rostdan ham to'g'ri javobmi?
                        const isActuallyCorrect = (() => {
                          const correctRef = q.correctAnswerText || q.correctOption;
                          if (!correctRef) return false;
                          
                          // To'g'ridan matn taqqoslash
                          if (isEqual(String(opt), String(correctRef))) return true;
                          
                          // correctRef harf (a/b/c/d) bo'lsa
                          const letterMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, e: 4 };
                          const correctIdx = letterMap[String(correctRef).toLowerCase().replace(/[^a-z]/g, '')];
                          if (correctIdx !== undefined) {
                            const correctText = String((q.options || [])[correctIdx] ?? '');
                            if (correctText && isEqual(String(opt), correctText)) return true;
                          }
                          
                          // opt o'zi harf bo'lsa
                          const optIdx = letterMap[String(opt).toLowerCase().replace(/[^a-z]/g, '')];
                          if (optIdx !== undefined) {
                            const optText = String((q.options || [])[optIdx] ?? '');
                            if (optText && isEqual(optText, String(correctRef))) return true;
                          }
                          return false;
                        })();

                        let cls = "px-3 py-2 rounded-md border text-sm transition-colors overflow-hidden break-words ";
                        if (isActuallyCorrect) cls += "bg-green-50 border-green-200 text-green-800 font-medium";
                        else if (isStudentChoice && !isCorrect) cls += "bg-red-50 border-red-200 text-red-800 font-medium";
                        else cls += "bg-white border-gray-100 text-gray-500";
                        return (
                          <div key={oIndex} className={cls}>
                            <FormattedText content={opt} />
                          </div>
                        );
                      })}
                    </div>

                    {!isCorrect && (
                      <div className="mt-4 pl-9 flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMistakeQuestion({
                              questionText: q.questionText,
                              options: q.options,
                              studentAnswer: typeof studentAns === 'object' && studentAns !== null ? studentAns.ans : String(studentAns ?? ''),
                              correctAnswer: String(q.correctAnswerText || q.correctOption || ''),
                              subject: q.subject || q.subtopic,
                              grade: result.grade,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-xl border border-blue-200 shadow-sm transition-all cursor-pointer"
                        >
                          <Sparkles size={14} className="text-blue-600 animate-pulse" />
                          AI bilan tushunish
                        </button>
                      </div>
                    )}
                  </motion.div>
                );
              })}

            </motion.div>
          </div>
        )}
      </div>

      <MistakeExplainerModal
        isOpen={!!selectedMistakeQuestion}
        onClose={() => setSelectedMistakeQuestion(null)}
        question={selectedMistakeQuestion}
      />
    </div>
  );
}
