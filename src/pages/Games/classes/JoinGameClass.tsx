import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Loader2, Search, ChevronRight, ArrowLeft, Users, School } from 'lucide-react';
import { PAPER, Panel } from '../../../components/games/kit/GameKit';
import { PressButton } from '../../../components/games/journey/PressButton';
import JoinByCode from '../../../components/games/ui/JoinByCode';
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
    return <div className="flex min-h-screen items-center justify-center" style={PAPER}><Loader2 className="h-7 w-7 animate-spin text-ink" aria-label="Yuklanmoqda" /></div>;
  }

  const needsName = Boolean(picked || codeParam || (classParam && !teacherParam));
  const input = 'h-13 w-full rounded-2xl border-2 border-line bg-paper px-4 text-base font-semibold outline-none transition-colors placeholder:font-normal placeholder:text-muted/70 focus:border-ink focus:bg-white';

  /** Saqlangan o'yinchi: bitta bosish bilan davom etish */
  const resume = (title: string, sub: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="flex w-full items-center gap-4 rounded-[22px] border-2 border-line bg-white p-4 text-left transition-[transform,box-shadow] duration-75 hover:border-muted active:translate-y-[4px] active:!shadow-none disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
      style={{ boxShadow: '0 5px 0 #D5DCE6' }}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xl font-semibold text-white" style={{ boxShadow: '0 3px 0 #14275F' }}>
        {title.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">{sub}</span>
      </span>
      {busy ? <Loader2 className="h-5 w-5 animate-spin text-muted" aria-hidden="true" /> : <span className="shrink-0 text-sm font-semibold text-ink">Davom etish</span>}
    </button>
  );

  return (
    <div className="min-h-screen font-sans text-graphite" style={PAPER}>
      <div className="mx-auto w-full max-w-md px-4 pb-12 pt-10 sm:pt-16">
        <p className="font-display text-xl font-semibold tracking-tight text-ink">O'yinlar</p>
        <h1 className="mt-6 font-display text-4xl font-semibold leading-tight tracking-tight">{needsName ? 'Ismingizni yozing' : "O'yinlarga kirish"}</h1>
        <p className="mt-2 text-base text-muted">
          {needsName ? "Ism sinf ro'yxatida va reytingda ko'rinadi." : "Sinfingizni toping, shunda natijalaringiz o'qituvchingizga boradi. Yoki sinfsiz o'ynang."}
        </p>

        <div className="mt-8 space-y-5">
          {saved && !needsName && !teacherParam && resume(saved.name, `${saved.className} sinfi${saved.schoolName ? `, ${saved.schoolName}` : ''}`,
            () => enter({ classId: saved.classId }, saved.name, { id: saved.classId, name: saved.className, teacherName: saved.teacherName || '', schoolName: saved.schoolName || '' }))}
          {!saved && guestSaved && !needsName && !teacherParam && resume(guestSaved, "Sinfsiz o'yinchi", () => playAsGuest(undefined, guestSaved))}

          <Panel className="p-5 sm:p-6">
            {!needsName ? (
              <>
                <h2 className="font-display text-xl font-semibold">Sinfim bilan kirish</h2>
                {!teacherParam && (
                  <label className="mt-3 flex h-13 items-center gap-2 rounded-2xl border-2 border-line bg-paper px-4 transition-colors focus-within:border-ink focus-within:bg-white">
                    <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Maktab yoki o'qituvchi nomi" aria-label="Maktab yoki o'qituvchi nomi"
                      className="w-full bg-transparent text-base outline-none placeholder:text-muted/70" autoFocus={!saved && !guestSaved} />
                  </label>
                )}
                <div className="mt-3 space-y-2">
                  {loadingList && <Loader2 className="mx-auto my-4 h-6 w-6 animate-spin text-ink" aria-label="Qidirilmoqda" />}
                  {!loadingList && classes.map(c => (
                    <button key={c.id} type="button" onClick={() => setPicked(c)}
                      className="flex w-full items-center gap-3 rounded-2xl border-2 border-line px-3 py-3 text-left transition-colors hover:border-ink/40 hover:bg-ink-soft/50 focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
                      <span className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-ink-soft px-2 font-display text-base font-semibold text-ink">{c.name.slice(0, 4)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold">{c.name} sinfi</span>
                        <span className="flex items-center gap-1 truncate text-sm text-muted"><Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{c.teacherName}{c.schoolName ? `, ${c.schoolName}` : ''}</span>
                      </span>
                      <ChevronRight className="h-5 w-5 text-muted" aria-hidden="true" />
                    </button>
                  ))}
                  {!loadingList && !classes.length && (teacherParam || query.trim().length >= 2) && (
                    <p className="py-3 text-sm text-muted">Sinf topilmadi. Boshqa nom bilan qidiring yoki pastda sinfsiz o'ynang.</p>
                  )}
                  {!loadingList && !teacherParam && query.trim().length < 2 && (
                    <p className="flex items-center gap-2 py-1 text-sm text-muted"><School className="h-4 w-4 shrink-0" aria-hidden="true" />Maktab yoki o'qituvchi nomidan kamida 2 harf yozing.</p>
                  )}
                </div>
              </>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {picked && (
                  <button type="button" onClick={() => setPicked(null)} className="flex w-full items-center gap-2 rounded-2xl bg-paper px-3 py-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
                    <ArrowLeft className="h-4 w-4 text-muted" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate"><b>{picked.name} sinfi</b>, {picked.teacherName}</span>
                    <span className="text-sm font-semibold text-ink">O'zgartirish</span>
                  </button>
                )}
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold">Ism va familiya</span>
                  <input value={name} onChange={e => setName(e.target.value)} maxLength={30} autoFocus placeholder="Ali Valiyev" autoComplete="name" className={input} />
                </label>
                <PressButton type="submit" disabled={busy}>{busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}Kirish</PressButton>
                <p className="text-sm text-muted">Ismingiz shu telefonda saqlanadi, keyingi safar qayta yozmaysiz.</p>
              </form>
            )}
            {error && <p className="mt-3 rounded-xl bg-pen-soft px-3 py-2 text-sm text-pen" role="alert">{error}</p>}
          </Panel>

          {!needsName && (
            <Panel className="p-5 sm:p-6">
              <form onSubmit={playAsGuest}>
                <h2 className="font-display text-xl font-semibold">Sinfsiz o'ynash</h2>
                <p className="mt-1 text-sm text-muted">Natijalar faqat shu telefonda saqlanadi, o'qituvchi hisobotiga tushmaydi.</p>
                <label className="mt-3 block">
                  <span className="sr-only">Ism va familiya</span>
                  <input value={guestName} onChange={e => { setGuestName(e.target.value); setGuestError(''); }} maxLength={30} placeholder="Ali Valiyev" autoComplete="name" className={input} />
                </label>
                {guestError && <p className="mt-2 text-sm text-pen" role="alert">{guestError}</p>}
                <PressButton type="submit" className="mt-4" variant="quiet">O'ynashni boshlash</PressButton>
              </form>
            </Panel>
          )}

          {!needsName && <JoinByCode />}

          <p className="text-center text-sm text-muted">
            O'qituvchimisiz? <Link to="/teacher/login" className="font-semibold text-ink underline underline-offset-2">Hisobingizga kiring</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
