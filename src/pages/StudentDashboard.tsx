import { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Award, Calendar, ChevronRight, TrendingUp, Bell } from 'lucide-react';
import { motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import MeshGradient from '../components/ui/MeshGradient';
import { useStudentHistory } from '../hooks/useApi';
import { computeAchievements } from '../utils/achievements';

interface TestResultItem {
  id: string;
  studentName: string;
  grade?: string;
  totalScore: number;
  score?: number;
  createdAt: string;
}

export default function StudentDashboard() {
  const { studentName } = useParams<{ studentName: string }>();
  const navigate = useNavigate();

  // Senior pattern: TanStack React Query handles caching, background refetch, deduplication
  const { data: rawResults, isLoading, error } = useStudentHistory(studentName);

  const results: TestResultItem[] = useMemo(() => {
    if (!Array.isArray(rawResults)) return [];
    return rawResults as TestResultItem[];
  }, [rawResults]);

  const { bestScore, avgScore, chartData } = useMemo(() => {
    if (results.length === 0) {
      return { bestScore: 0, avgScore: 0, chartData: [] };
    }
    const best = Math.max(...results.map(r => r.totalScore || 0));
    const avg = Math.round(results.reduce((acc, curr) => acc + (curr.totalScore || 0), 0) / results.length);
    const chart = [...results].reverse().map((r, i) => ({
      name: `Test ${i + 1}`,
      score: r.totalScore,
      date: new Date(r.createdAt).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'short' })
    }));
    return { bestScore: best, avgScore: avg, chartData: chart };
  }, [results]);

  const achievements = useMemo(
    () => computeAchievements(results.map(r => ({ percent: r.totalScore || 0, createdAt: r.createdAt }))),
    [results]
  );

  if (!studentName) {
    navigate('/');
    return null;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fdfdfd] flex items-center justify-center font-sans">
        <MeshGradient />
        <div className="flex flex-col items-center gap-4 relative z-10">
          <Loader2 className="w-8 h-8 animate-spin text-black" />
          <p className="text-xs font-bold uppercase tracking-widest">Ma'lumotlar yuklanmoqda...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#fdfdfd] flex items-center justify-center font-sans">
        <div className="text-center p-6 bg-white/80 backdrop-blur rounded-2xl border border-black/10">
          <p className="text-red-500 mb-4 font-medium">{(error as Error)?.message || 'Xatolik yuz berdi'}</p>
          <button 
            onClick={() => navigate('/')} 
            className="px-5 py-2.5 bg-black text-white rounded-xl text-sm font-semibold hover:bg-neutral-800 transition-colors"
          >
            Bosh sahifaga qaytish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdfdfd] text-[#111111] font-sans relative selection:bg-black selection:text-white">
      <MeshGradient />

      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 relative z-10 space-y-12">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate(-1)} 
              className="p-2 bg-white border border-black/10 rounded-full hover:bg-neutral-100 transition-colors"
              aria-label="Orqaga"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{studentName}</h1>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-widest mt-1">Shaxsiy Kabinet</p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <div className="w-12 h-12 bg-black text-white rounded-full flex items-center justify-center font-bold text-xl shadow-lg">
              {studentName?.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="bg-white/80 backdrop-blur-xl border border-black/10 p-6 rounded-3xl shadow-sm">
            <div className="flex items-center gap-3 mb-2 text-gray-500">
              <Award className="w-5 h-5" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Eng Yuqori Ball</span>
            </div>
            <div className="text-4xl font-bold">{bestScore} <span className="text-xl text-gray-500 font-medium">/100</span></div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }} className="bg-white/80 backdrop-blur-xl border border-black/10 p-6 rounded-3xl shadow-sm">
            <div className="flex items-center gap-3 mb-2 text-gray-500">
              <TrendingUp className="w-5 h-5" />
              <span className="text-[10px] font-bold uppercase tracking-widest">O'rtacha Ball</span>
            </div>
            <div className="text-4xl font-bold">{avgScore} <span className="text-xl text-gray-500 font-medium">/100</span></div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.2 }} className="bg-white/80 backdrop-blur-xl border border-black/10 p-6 rounded-3xl shadow-sm">
            <div className="flex items-center gap-3 mb-2 text-gray-500">
              <Calendar className="w-5 h-5" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Jami Testlar</span>
            </div>
            <div className="text-4xl font-bold">{results.length} <span className="text-xl text-gray-500 font-medium">ta</span></div>
          </motion.div>
        </div>

        {/* Telegram Connect Card */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.25 }} className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 p-6 rounded-3xl shadow-sm relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-blue-500/10 rounded-full blur-3xl" />
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
                <Bell className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 mb-1">Telegram Bildirishnomalari</h3>
                <p className="text-sm text-gray-600 leading-relaxed max-w-lg">Yangi test natijalari chiqqanda avtomatik ravishda Telegram orqali xabar oling. Botga kirib quyidagi buyruqni yuboring:</p>
                <div className="mt-3 inline-block bg-white border border-blue-200 px-4 py-2 rounded-xl text-sm font-mono text-blue-700 font-medium selection:bg-blue-100">
                  /obuna {studentName}
                </div>
              </div>
            </div>
            <a href="https://t.me/maktab_diagnostika_bot" target="_blank" rel="noopener noreferrer" className="w-full md:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors text-center shadow-sm shadow-blue-200">
              Botga o'tish
            </a>
          </div>
        </motion.div>

        {/* Yutuqlar (nishonlar) */}
        {results.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.28 }} className="bg-white/80 backdrop-blur-xl border border-black/10 p-6 md:p-8 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-sm font-bold uppercase tracking-widest">Yutuqlar</h3>
              <span className="text-xs font-semibold text-gray-500">{achievements.filter(a => a.earned).length} / {achievements.length}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {achievements.map(a => (
                <div
                  key={a.id}
                  title={a.description}
                  className={`p-4 rounded-2xl border text-center transition-all ${a.earned ? 'border-amber-200 bg-amber-50/60' : 'border-black/5 bg-gray-50 opacity-50 grayscale'}`}
                >
                  <div className="text-3xl mb-2" aria-hidden>{a.emoji}</div>
                  <p className="text-xs font-bold text-gray-900">{a.title}</p>
                  <p className="text-[10px] text-gray-500 mt-1 leading-snug">{a.description}</p>
                  {!a.earned && a.progress && <p className="text-[10px] font-mono text-gray-500 mt-1">{a.progress}</p>}
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Progress chart */}
        {results.length > 1 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.3 }} className="bg-white/80 backdrop-blur-xl border border-black/10 p-6 md:p-8 rounded-3xl shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-widest mb-6">O'zlashtirish Dinamikasi</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{ borderRadius: '16px', border: '1px solid rgba(0,0,0,0.1)', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                    cursor={{ stroke: '#000', strokeWidth: 1, strokeDasharray: '4 4' }}
                  />
                  <Line type="monotone" dataKey="score" stroke="#111111" strokeWidth={3} dot={{ r: 4, fill: '#111111', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        )}

        {/* History table */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.4 }} className="bg-white/80 backdrop-blur-xl border border-black/10 rounded-3xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-black/5 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-widest">Testlar Tarixi</h3>
          </div>
          {results.length === 0 ? (
            <div className="p-12 text-center text-gray-500">Hech qanday natija topilmadi.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-neutral-50/50 text-[10px] uppercase tracking-widest text-gray-500 font-bold border-b border-black/5">
                    <th className="px-6 py-4">Sana</th>
                    <th className="px-6 py-4">Sinf/Fan</th>
                    <th className="px-6 py-4">Natija</th>
                    <th className="px-6 py-4 text-right">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {results.map((result) => {
                    const isPass = result.totalScore >= 70;
                    return (
                      <tr key={result.id} className="hover:bg-neutral-50 transition-colors group cursor-pointer" onClick={() => navigate(`/summary/${result.id}`)}>
                        <td className="px-6 py-5 text-sm font-medium">
                          {new Date(result.createdAt).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="px-6 py-5">
                          <span className="px-3 py-1 bg-neutral-100 rounded-lg text-xs font-semibold">{result.grade || '5'}-sinf</span>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <span className="text-xl font-bold">{result.totalScore}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${isPass ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {isPass ? "O'tdi" : "Yiqildi"}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-5 text-right">
                          <button className="p-2 rounded-full hover:bg-black hover:text-white transition-colors border border-black/10" aria-label="Natijani ochish">
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
