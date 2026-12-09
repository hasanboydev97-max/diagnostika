import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Gamepad2, Loader2, Search, ChevronRight, ArrowLeft, Users, School, Play } from 'lucide-react';
import {
  joinGameClass, fetchClassDirectory, getStudentProfile, verifyGameClassSession, getGuestName, saveGuestName,
  type DirectoryClass,
} from '../../../lib/gameClass';

/**
 * O'quvchi o'yinlarga kiradi: sinfini tanlaydi va ism-familiyasini yozadi — kod shart emas.
 * Sinf va ism telefonda saqlanadi: keyingi safar bitta tugma bilan kiradi.
 *  ?t=<o'qituvchi ID>   — o'qituvchining umumiy havolasi: darhol uning sinflari ko'rinadi
 *  ?class=<sinf ID>     — aniq sinf havolasi/QR
 *  ?code=<6 belgi>      — eski havola/QR lar uchun
 */
export default function JoinGameClass() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const teacherParam = params.get('t') || '';
  const classParam = params.get('class') || '';
  const codeParam = (params.get('code') || '').toUpperCase().slice(0, 6);

  const saved = useMemo(() => getStudentProfile(), []);
  const guestSaved = useMemo(() => (saved ? '' : getGuestName()), [saved]);
  const [guestName, setGuestName] = useState(guestSaved);
  const [guestError, setGuestError] = useState('');
  const [checking, setChecking] = useState(true);
  const [query, setQuery] = useState('');
  const [classes, setClasses] = useState<DirectoryClass[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [picked, setPicked] = useState<DirectoryClass | null>(null);
  const [name, setName] = useState(saved?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Faol sessiya bo'lsa (yoki saqlangan profil bilan qayta kirib bo'lsa) — darhol o'yinlarga
  useEffect(() => {
    if (teacherParam || classParam || codeParam) { setChecking(false); return; }
    verifyGameClassSession().then(s => { if (s) navigate('/games', { replace: true }); else setChecking(false); });
  }, [navigate, teacherParam, classParam, codeParam]);

  // O'qituvchi havolasi yoki aniq sinf havolasi bo'lsa — sinflarni darhol yuklaymiz
  useEffect(() => {
    if (!teacherParam) return;
    setLoadingList(true);
    fetchClassDirectory({ t: teacherParam })
      .then(list => {
        setClasses(list);
        const match = classParam && list.find(c => c.id === classParam);
        if (match) setPicked(match);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoadingList(false));
  }, [teacherParam, classParam]);

  // Qidiruv (maktab yoki o'qituvchi nomi)
  useEffect(() => {
    if (teacherParam) return;
    const q = query.trim();
    if (q.length < 2) { setClasses([]); return; }
    setLoadingList(true);
    const timer = setTimeout(() => {
      fetchClassDirectory({ q })
        .then(setClasses)
        .catch(e => setError(e.message))
        .finally(() => setLoadingList(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, teacherParam]);

  const enter = async (target: { classId?: string; code?: string }, studentName: string, meta?: DirectoryClass | null) => {
    setError('');
    if (!studentName.trim()) { setError('Ism-familiyangizni kiriting'); return; }
    setBusy(true);
    try {
      await joinGameClass(target, studentName, { teacherName: meta?.teacherName, schoolName: meta?.schoolName });
      navigate('/games');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  /** Sinfsiz o'ynash: faqat ism-familiya, sinf/o'qituvchi shart emas */
  const playAsGuest = (e?: React.FormEvent, nameOverride?: string) => {
    e?.preventDefault();
    const n = (nameOverride ?? guestName).replace(/\s+/g, ' ').trim();
    if (n.length < 2) { setGuestError('Ism-familiyangizni yozing'); return; }
    saveGuestName(n);
    navigate('/games');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (picked) void enter({ classId: picked.id }, name, picked);
    else if (classParam && !teacherParam) void enter({ classId: classParam }, name);
    else if (codeParam) void enter({ code: codeParam }, name);
    else setError('Avval sinfingizni tanlang');
  };

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  }

  const needsName = Boolean(picked || codeParam || (classParam && !teacherParam));

  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-50 p-4 pt-10 font-sans sm:items-center sm:pt-4">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">O'yinlarga kirish</h1>
          <p className="mt-1 text-sm text-slate-500">
            {needsName ? 'Ism-familiyangizni yozing' : 'Sinfingizni tanlang va ism-familiyangizni yozing'}
          </p>
        </div>

        {/* Saqlangan o'quvchi: bitta tugma bilan */}
        {saved && !needsName && !teacherParam && (
          <button
            onClick={() => enter({ classId: saved.classId }, saved.name, { id: saved.classId, name: saved.className, teacherName: saved.teacherName || '', schoolName: saved.schoolName || '' })}
            disabled={busy}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md disabled:opacity-60 cursor-pointer"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-base font-semibold text-emerald-700">
              {saved.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{saved.name}</span>
              <span className="block truncate text-sm text-slate-500">{saved.className} sinfi{saved.schoolName ? ` · ${saved.schoolName}` : ''}</span>
            </span>
            {busy ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : <span className="text-sm font-semibold text-emerald-700">Davom etish</span>}
          </button>
        )}

        {/* Sinfsiz saqlangan o'quvchi: bitta tugma bilan */}
        {!saved && guestSaved && !needsName && !teacherParam && (
          <button
            onClick={() => playAsGuest(undefined, guestSaved)}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md cursor-pointer"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-base font-semibold text-emerald-700">
              {guestSaved.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{guestSaved}</span>
              <span className="block truncate text-sm text-slate-500">Sinfsiz o'yinchi</span>
            </span>
            <span className="text-sm font-semibold text-emerald-700">Davom etish</span>
          </button>
        )}

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          {!needsName ? (
            <>
              {!teacherParam && (
                <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 focus-within:border-emerald-400 focus-within:bg-white">
                  <Search className="h-4 w-4 shrink-0 text-slate-400" />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Maktab yoki o'qituvchi nomi"
                    className="w-full bg-transparent text-sm outline-none"
                    autoFocus={!saved}
                  />
                </label>
              )}

              <div className="mt-3 space-y-1.5">
                {loadingList && <Loader2 className="mx-auto my-4 h-5 w-5 animate-spin text-slate-400" />}
                {!loadingList && classes.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setPicked(c)}
                    className="flex w-full items-center gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 cursor-pointer"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-semibold text-slate-700">{c.name.slice(0, 4)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900">{c.name}</span>
                      <span className="flex items-center gap-1 truncate text-xs text-slate-500">
                        <Users className="h-3 w-3" /> {c.teacherName}{c.schoolName ? ` · ${c.schoolName}` : ''}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </button>
                ))}
                {!loadingList && !classes.length && (teacherParam || query.trim().length >= 2) && (
                  <p className="py-4 text-center text-sm text-slate-500">Sinf topilmadi. Pastda ismingizni yozib, sinfsiz o'ynashingiz mumkin.</p>
                )}
                {!loadingList && !teacherParam && query.trim().length < 2 && (
                  <p className="flex items-center gap-1.5 py-2 text-xs text-slate-500">
                    <School className="h-3.5 w-3.5" /> Maktabingiz yoki o'qituvchingiz nomidan kamida 2 harf yozing.
                  </p>
                )}
              </div>
            </>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {picked && (
                <button type="button" onClick={() => setPicked(null)} className="flex w-full items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-left text-sm cursor-pointer">
                  <ArrowLeft className="h-4 w-4 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate"><b>{picked.name}</b> sinfi · {picked.teacherName}</span>
                  <span className="text-xs font-semibold text-emerald-700">O'zgartirish</span>
                </button>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Ism va familiya</span>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  maxLength={30}
                  autoFocus
                  placeholder="Ali Valiyev"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                />
              </label>
              <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 font-semibold text-white transition hover:bg-black disabled:opacity-60 cursor-pointer">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Kirish
              </button>
              <p className="text-center text-xs text-slate-500">Ismingiz shu telefonda saqlanadi — keyingi safar qayta yozmaysiz.</p>
            </form>
          )}
          {error && <p className="mt-3 text-sm text-rose-600" role="alert">{error}</p>}
        </div>

        {!needsName && (
          <form onSubmit={playAsGuest} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <p className="font-semibold text-slate-900">Sinfsiz o'ynash</p>
            <p className="mt-0.5 text-sm text-slate-500">Ism-familiyangizni yozing va darhol o'ynang.</p>
            <div className="mt-3 flex gap-2">
              <input
                value={guestName}
                onChange={e => { setGuestName(e.target.value); setGuestError(''); }}
                maxLength={30}
                placeholder="Ali Valiyev"
                aria-label="Ism va familiya"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
              <button type="submit" className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-black cursor-pointer">
                <Play className="h-4 w-4" /> O'ynash
              </button>
            </div>
            {guestError && <p className="mt-2 text-sm text-rose-600" role="alert">{guestError}</p>}
            <p className="mt-2 text-xs text-slate-500">Ismingiz shu telefonda saqlanadi. Natijalar o'qituvchi hisobotiga faqat sinf orqali kirilganda tushadi.</p>
          </form>
        )}

        <p className="text-center text-xs text-slate-500">
          O'qituvchimisiz? <Link to="/teacher/login" className="font-semibold text-emerald-700 underline">Hisobingizga kiring</Link>
        </p>
      </div>
    </div>
  );
}
