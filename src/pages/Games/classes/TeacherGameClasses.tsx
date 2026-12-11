import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Users, Plus, Copy, QrCode, BarChart3, Loader2, Trophy, Power, Link2 } from 'lucide-react';
import { getAuthHeaders, getToken, getTeacher } from '../../../lib/auth';
import ShareQrModal from '../../../components/ShareQrModal';
import { GAMES } from '../../../components/games/ui/gameCatalog';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const GAME_TITLE: Record<string, string> = {
  ...Object.fromEntries(GAMES.map(g => [g.id, g.title])),
};

interface GameClassRow { id: string; code: string; name: string; isActive: boolean; students: number; answers: number; lastAt: string | null }
interface Report {
  class: { id: string; code: string; name: string };
  days: number;
  students: { rank: number; name: string; answers: number; correct: number; accuracy: number; avgTimeSec: number | null; weakTopics: { subject: string; topic: string; gameId: string; wrong: number }[] }[];
  topics: { subject: string; topic: string; gameId: string; answers: number; wrong: number; errorRate: number }[];
  games: { gameId: string; answers: number; correct: number }[];
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...getAuthHeaders(), ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || `Xatolik (${res.status})`), { status: res.status });
  return data as T;
}

const topicLabel = (t: { subject: string; topic: string; gameId: string }) =>
  [t.subject, t.topic].filter(Boolean).join(' · ') || GAME_TITLE[t.gameId] || t.gameId;

export default function TeacherGameClasses() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<GameClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [qrFor, setQrFor] = useState<GameClassRow | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [school, setSchool] = useState<{ school: string | null; rows: { rank: number; name: string; className: string; correct: number; accuracy: number }[] } | null>(null);

  // O'quvchi kod kiritmaydi: umumiy havolada o'qituvchining sinflari ro'yxati chiqadi, u o'zinikini tanlaydi
  const me = getTeacher();
  const teacherId = String(me?.id || me?._id || '');
  const joinUrl = (classId?: string) => `${window.location.origin}/games/join?t=${teacherId}${classId ? `&class=${classId}` : ''}`;
  const [generalQr, setGeneralQr] = useState(false);

  const load = useCallback(async () => {
    try {
      setClasses(await api<GameClassRow[]>('/games/classes'));
    } catch (e: any) {
      if (e.status === 401) navigate('/teacher/login'); else toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!getToken()) { navigate('/teacher/login'); return; }
    load();
    api<typeof school>('/games/school-leaderboard').then(setSchool).catch(() => {});
  }, [load, navigate]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) { toast.error('Sinf nomini kiriting'); return; }
    setCreating(true);
    try {
      const c = await api<GameClassRow>('/games/classes', { method: 'POST', body: JSON.stringify({ name: newName }) });
      toast.success(`"${c.name}" sinfi yaratildi`);
      setNewName('');
      load();
    } catch (e: any) { toast.error(e.message); } finally { setCreating(false); }
  };

  const toggle = async (c: GameClassRow) => {
    try {
      await api(`/games/classes/${c.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !c.isActive }) });
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 font-sans text-zinc-900">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate('/games')} className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-100 border border-zinc-200/60 cursor-pointer" aria-label="O'yinlarga qaytish">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2"><Users className="w-4 h-4 text-indigo-600" /> Sinflar va hisobotlar</h1>
            <p className="text-xs text-zinc-500">O'quvchilar sinf kodi bilan kiradi, har javobi sizning hisobotingizga tushadi</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <form onSubmit={create} className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-2">
          <input value={newName} onChange={e => setNewName(e.target.value)} maxLength={60} placeholder="Sinf nomi, masalan: 7-A" className="flex-1 px-3 py-2 border border-zinc-200 rounded-xl text-sm" />
          <button disabled={creating} className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer">
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Sinf yaratish
          </button>
        </form>

        {classes.length > 0 && teacherId && (
          <section className="bg-white border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="font-semibold flex items-center gap-1.5"><Link2 className="w-4 h-4 text-emerald-700" /> O'quvchilar uchun havola</p>
              <p className="text-xs text-zinc-500 mt-0.5">Hamma sinflaringiz uchun bitta havola. O'quvchi ochadi, sinfini tanlaydi va ism-familiyasini yozadi — kod kerak emas. Ismi telefonida saqlanadi.</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => { navigator.clipboard.writeText(joinUrl()); toast.success('Havola nusxalandi'); }} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer hover:bg-emerald-700"><Copy className="w-3.5 h-3.5" /> Nusxalash</button>
              <button onClick={() => setGeneralQr(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 text-xs font-semibold cursor-pointer"><QrCode className="w-3.5 h-3.5" /> QR</button>
            </div>
          </section>
        )}

        {loading ? <Loader2 className="w-6 h-6 animate-spin mx-auto text-zinc-500" /> : classes.length === 0 ? (
          <p className="text-center text-sm text-zinc-500 py-8">Hali sinf yo'q. Birinchi sinfingizni yarating va kodini o'quvchilarga bering.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {classes.map(c => (
              <div key={c.id} className={`bg-white border rounded-2xl p-4 space-y-3 ${c.isActive ? 'border-zinc-200' : 'border-zinc-200 opacity-60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-zinc-500">{c.students} o'quvchi · {c.answers} javob{!c.isActive && ' · yopilgan'}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setReportFor(c.id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold cursor-pointer"><BarChart3 className="w-3.5 h-3.5" /> Hisobot</button>
                  <button onClick={() => { navigator.clipboard.writeText(joinUrl(c.id)); toast.success('Havola nusxalandi'); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold cursor-pointer"><Copy className="w-3.5 h-3.5" /> Havola</button>
                  <button onClick={() => setQrFor(c)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold cursor-pointer"><QrCode className="w-3.5 h-3.5" /> QR</button>
                  <button onClick={() => toggle(c)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold cursor-pointer"><Power className="w-3.5 h-3.5" /> {c.isActive ? 'Yopish' : 'Ochish'}</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {reportFor && <ClassReport classId={reportFor} onClose={() => setReportFor(null)} />}

        {school && school.rows.length > 0 && (
          <section className="bg-white border border-zinc-200 rounded-2xl p-4">
            <h2 className="text-sm font-semibold flex items-center gap-1.5 mb-3"><Trophy className="w-4 h-4 text-amber-500" /> {school.school ? `${school.school} — maktab reytingi` : 'Barcha sinflaringiz reytingi'} (30 kun)</h2>
            <ol className="divide-y divide-zinc-100 text-sm">
              {school.rows.slice(0, 20).map(r => (
                <li key={`${r.rank}-${r.name}-${r.className}`} className="py-2 flex items-center gap-3">
                  <span className="w-6 text-right font-mono text-zinc-500">{r.rank}</span>
                  <span className="flex-1 truncate">{r.name} <span className="text-zinc-500">· {r.className}</span></span>
                  <span className="font-semibold">{r.correct}</span>
                  <span className="w-12 text-right text-zinc-500">{r.accuracy}%</span>
                </li>
              ))}
            </ol>
            {!school.school && <p className="text-xs text-zinc-500 mt-2">Profilingizda maktab nomini ko'rsatsangiz, shu maktabdagi barcha o'qituvchilar sinflari birga reytingga kiradi.</p>}
          </section>
        )}
      </main>

      {qrFor && <ShareQrModal open onClose={() => setQrFor(null)} url={joinUrl(qrFor.id)} title={`${qrFor.name} sinfi`} />}
      {generalQr && <ShareQrModal open onClose={() => setGeneralQr(false)} url={joinUrl()} title="O'yinlarga kirish — sinfingizni tanlang" />}
    </div>
  );
}

function ClassReport({ classId, onClose }: { classId: string; onClose: () => void }) {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setReport(null);
    api<Report>(`/games/classes/${classId}/report?days=${days}`).then(setReport).catch(e => setError(e.message));
  }, [classId, days]);

  if (error) return <p className="text-sm text-rose-600">{error}</p>;
  if (!report) return <Loader2 className="w-6 h-6 animate-spin mx-auto text-zinc-500" />;

  const maxWrong = Math.max(1, ...report.topics.map(t => t.wrong));

  return (
    <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{report.class.name} — hisobot</h2>
        <div className="flex items-center gap-2">
          <select value={days} onChange={e => setDays(Number(e.target.value))} className="px-2 py-1.5 border border-zinc-200 rounded-lg text-xs">
            <option value={7}>7 kun</option><option value={30}>30 kun</option><option value={90}>90 kun</option>
          </select>
          <button onClick={onClose} className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs cursor-pointer">Yopish</button>
        </div>
      </div>

      {report.students.length === 0 ? (
        <p className="text-sm text-zinc-500">Bu davrda hali javoblar yo'q. O'quvchilar kod bilan kirib o'ynagach, natijalar shu yerda chiqadi.</p>
      ) : (
        <>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">Ko'p xato qilingan mavzular</h3>
            <ul className="space-y-1.5">
              {report.topics.filter(t => t.wrong > 0).slice(0, 10).map(t => (
                <li key={`${t.gameId}-${t.subject}-${t.topic}`} className="text-sm">
                  <div className="flex justify-between gap-3"><span className="truncate">{topicLabel(t)}</span><span className="shrink-0 text-zinc-500">{t.wrong}/{t.answers} xato ({t.errorRate}%)</span></div>
                  <div className="h-1.5 bg-zinc-100 rounded-full mt-1"><div className="h-full bg-rose-400 rounded-full" style={{ width: `${(t.wrong / maxWrong) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>

          <div className="overflow-x-auto">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">O'quvchilar (sinf reytingi)</h3>
            <table className="w-full text-sm min-w-[560px]">
              <thead className="text-left text-xs text-zinc-500">
                <tr><th className="py-1 w-8">#</th><th>Ism</th><th className="text-right">To'g'ri</th><th className="text-right">Aniqlik</th><th className="text-right">O'rt. vaqt</th><th className="pl-4">Zaif mavzular</th></tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {report.students.map(s => (
                  <tr key={s.name}>
                    <td className="py-2 font-mono text-zinc-500">{s.rank}</td>
                    <td className="font-medium">{s.name}</td>
                    <td className="text-right">{s.correct}/{s.answers}</td>
                    <td className={`text-right ${s.accuracy < 50 ? 'text-rose-600' : s.accuracy >= 80 ? 'text-emerald-700' : ''}`}>{s.accuracy}%</td>
                    <td className="text-right text-zinc-500">{s.avgTimeSec ? `${s.avgTimeSec} s` : '—'}</td>
                    <td className="pl-4 text-xs text-zinc-600">{s.weakTopics.map(topicLabel).join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">O'yinlar bo'yicha</h3>
            <div className="flex flex-wrap gap-2">
              {report.games.map(g => (
                <span key={g.gameId} className="px-3 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200 text-xs">
                  {GAME_TITLE[g.gameId] || g.gameId}: {g.correct}/{g.answers}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
