import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Route, LayoutGrid, Trophy, Flame, Star, LogOut, Users, Database, ArrowLeft, Crown } from 'lucide-react';
import { fetchCurrentTeacher, getToken } from '../../lib/auth';
import { verifyGameClassSession, clearGameClassSession, getGuestName, type GameClassSession } from '../../lib/gameClass';
import {
  loadProgress, totalStars, streakDays, playedToday, clearActiveStage, STAGES, SECTIONS, type Progress,
} from '../../lib/journey';
import JourneyPath from '../../components/games/journey/JourneyPath';
import Leaderboard, { LeaderboardPeek } from '../../components/games/journey/Leaderboard';
import { PressButton } from '../../components/games/journey/PressButton';
import JoinByCode from '../../components/games/ui/JoinByCode';
import GameIcon from '../../components/games/ui/GameIcon';
import { GAMES, CATEGORY_STYLE, type GameCategory } from '../../components/games/ui/gameCatalog';

type Tab = 'path' | 'games' | 'rank';
const TABS: { id: Tab; label: string; icon: typeof Route }[] = [
  { id: 'path', label: "Yo'l", icon: Route },
  { id: 'games', label: "O'yinlar", icon: LayoutGrid },
  { id: 'rank', label: 'Reyting', icon: Trophy },
];

/** Daftar katagi: o'yinlar bo'limining foni */
const PAPER = {
  backgroundColor: '#F7F9FC',
  backgroundImage: 'linear-gradient(#E4EAF4 1px, transparent 1px), linear-gradient(90deg, #E4EAF4 1px, transparent 1px)',
  backgroundSize: '28px 28px',
};

export default function GamesList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'path') as Tab;
  const setTab = (t: Tab) => { setParams(t === 'path' ? {} : { tab: t }, { replace: true }); window.scrollTo({ top: 0 }); };

  const [teacher, setTeacher] = useState<{ name?: string; plan?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [student, setStudent] = useState<GameClassSession | null>(null);
  const [guest, setGuest] = useState('');
  const [progress] = useState<Progress>(loadProgress);
  const [category, setCategory] = useState<GameCategory | 'all'>('all');

  useEffect(() => {
    // Yo'lga qaytildi: endi o'ynalgan o'yin «faol bosqich» emas (erkin o'yin bo'lib qoladi)
    clearActiveStage();
    if (getToken()) {
      fetchCurrentTeacher().then(fresh => { setTeacher(fresh); setLoading(false); });
      return;
    }
    verifyGameClassSession().then(s => {
      if (!s) {
        const g = getGuestName();
        if (!g) { navigate('/games/join'); return; }
        setGuest(g);
      } else setStudent(s);
      setLoading(false);
    });
  }, [navigate]);

  const leave = () => { clearGameClassSession(); navigate('/games/join'); };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={PAPER}>
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-ink border-t-transparent" role="status" aria-label="Yuklanmoqda" />
      </div>
    );
  }

  const isTeacher = Boolean(getToken());
  const isPremium = teacher?.plan === 'premium' || Boolean(student) || Boolean(guest);
  const me = student?.name || guest || teacher?.name || '';
  const stars = totalStars(progress);
  const streak = streakDays();
  const today = playedToday();
  const done = Object.values(progress.stars).filter(v => v > 0).length;

  const stats = (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold tabular-nums ${streak ? 'text-[#C2410C]' : 'text-muted'}`} title="Ketma-ket o'ynagan kunlaringiz">
        <Flame className={`h-5 w-5 ${streak ? 'fill-[#FB923C] text-[#C2410C]' : ''}`} aria-hidden="true" />{streak}
        <span className="sr-only">kun ketma-ket</span>
      </span>
      <span className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold tabular-nums text-[#8A6100]" title="Yo'ldagi yulduzlar">
        <Star className="h-5 w-5 fill-[#F5B301] text-[#D99A00]" aria-hidden="true" />{stars}
        <span className="sr-only">yulduz</span>
      </span>
    </div>
  );

  return (
    <div className="min-h-screen font-sans text-graphite" style={PAPER}>
      {/* Yuqori panel */}
      <header className="sticky top-0 z-30 border-b-2 border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
          <button type="button" onClick={() => (isTeacher ? navigate('/online-tests') : leave())} aria-label={isTeacher ? 'Bosh panelga qaytish' : "O'yinlardan chiqish"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-paper hover:text-graphite focus-visible:outline-2 focus-visible:outline-ink cursor-pointer">
            {isTeacher ? <ArrowLeft className="h-5 w-5" aria-hidden="true" /> : <LogOut className="h-5 w-5" aria-hidden="true" />}
          </button>
          <p className="font-display text-xl font-semibold tracking-tight">O'yinlar</p>

          <nav aria-label="O'yinlar bo'limlari" className="ml-4 hidden items-center gap-1 md:flex">
            {TABS.map(t => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                className={`flex h-11 items-center gap-2 rounded-xl border-2 px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer ${tab === t.id ? 'border-ink/25 bg-ink-soft text-ink' : 'border-transparent text-muted hover:bg-paper hover:text-graphite'}`}>
                <t.icon className="h-5 w-5" aria-hidden="true" />{t.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            {stats}
            {isTeacher && (
              <>
                <button type="button" onClick={() => navigate('/games/classes')} className="hidden h-10 items-center gap-1.5 rounded-xl border-2 border-line bg-white px-3 text-sm font-semibold hover:border-muted focus-visible:outline-2 focus-visible:outline-ink sm:flex cursor-pointer">
                  <Users className="h-4 w-4" aria-hidden="true" />Sinflar
                </button>
                <button type="button" onClick={() => navigate('/games/content')} className="hidden h-10 items-center gap-1.5 rounded-xl border-2 border-line bg-white px-3 text-sm font-semibold hover:border-muted focus-visible:outline-2 focus-visible:outline-ink sm:flex cursor-pointer">
                  <Database className="h-4 w-4" aria-hidden="true" />Kontent
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {!isPremium ? (
        <main className="mx-auto max-w-md px-4 py-16 text-center">
          <Crown className="mx-auto h-12 w-12 text-[#D99A00]" aria-hidden="true" />
          <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight">O'yinlar Premium tarifda ochiladi</h1>
          <p className="mt-2 text-base text-muted">Premium bilan o'quvchilaringiz {GAMES.length} ta o'yinni bosqichma-bosqich o'ynaydi, natijalari sizning hisobotingizga tushadi.</p>
          <PressButton className="mt-8" onClick={() => navigate('/')}>Tarifni tanlash</PressButton>
        </main>
      ) : (
        <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-28 pt-6 sm:px-6 md:pb-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12 lg:pt-10">
          <main className="mx-auto w-full max-w-xl lg:mx-0 lg:max-w-none">
            {tab === 'path' && (
              <div className="mx-auto max-w-md">
                {(student || guest) && (
                  <div className="mb-6 flex items-center gap-2 rounded-[18px] border-2 border-line bg-white p-3 lg:hidden">
                    <p className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold">{me}</span><span className="text-muted">{student ? `, ${student.className} sinfi` : ', sinfsiz'}</span></p>
                    {!student && <button type="button" onClick={() => navigate('/games/join')} className="flex h-10 items-center gap-1.5 rounded-xl border-2 border-line px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ink cursor-pointer"><Users className="h-4 w-4" aria-hidden="true" />Sinfga</button>}
                  </div>
                )}
                <div className="mb-8">
                  <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{me ? `${me.split(' ')[0]}, davom etamiz` : "O'quv yo'li"}</h1>
                  <p className="mt-1 text-base text-muted">{done === 0 ? "Birinchi bosqichdan boshlang. Har bosqichni o'tsangiz, keyingisi ochiladi." : `${STAGES.length} ta bosqichdan ${done} tasi bajarildi.`}</p>
                </div>
                <JourneyPath progress={progress} />
              </div>
            )}

            {tab === 'games' && (
              <div className="pb-24">
                <h1 className="font-display text-3xl font-semibold tracking-tight">Barcha o'yinlar</h1>
                <p className="mt-1 text-base text-muted">Istalgan o'yinni erkin o'ynang. Bosqichlar faqat yo'ldan o'ynalganda ochiladi.</p>
                <div className="mt-5"><JoinByCode /></div>
                <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-2">
                  {(['all', 'math', 'logic', 'languages'] as const).map(c => (
                    <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={category === c}
                      className={`shrink-0 rounded-full border-2 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer ${category === c ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-muted'}`}>
                      {c === 'all' ? 'Hammasi' : CATEGORY_STYLE[c].label}
                    </button>
                  ))}
                </div>
                <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                  {GAMES.filter(g => category === 'all' || g.category === category).map(g => {
                    const stage = STAGES.find(s => s.gameId === g.id);
                    const st = stage ? progress.stars[stage.id] || 0 : 0;
                    return (
                      <li key={g.id}>
                        <button type="button" onClick={() => navigate(g.route)}
                          className="flex h-full w-full items-start gap-4 rounded-[22px] border-2 border-line bg-white p-4 text-left shadow-[0_5px_0_#D5DCE6] transition-[transform,box-shadow] duration-75 hover:border-muted active:translate-y-[4px] active:shadow-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer">
                          <GameIcon gameId={g.id} size="md" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-base font-semibold leading-snug">{g.title}</span>
                            <span className="mt-0.5 block text-sm text-muted">{g.tagline}</span>
                            <span className="mt-2 flex items-center gap-2 text-sm text-muted">
                              {stage && <span>{stage.id}-bosqich</span>}
                              {st > 0 && <span className="flex" aria-label={`${st} yulduz`}>{[1, 2, 3].map(k => <Star key={k} aria-hidden="true" className={`h-3.5 w-3.5 ${k <= st ? 'fill-[#F5B301] text-[#D99A00]' : 'fill-line text-line'}`} />)}</span>}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {tab === 'rank' && <Leaderboard me={me} student={student} />}
          </main>

          {/* O'ng ustun: kun, progress, reyting */}
          <aside className="hidden space-y-5 lg:block" aria-label="Sizning natijalaringiz">
            <div className="sticky top-24 space-y-5">
              <div className="rounded-[22px] border-2 border-line bg-white p-5">
                <p className="text-sm text-muted">{student ? `${student.className} sinfi` : guest ? 'Sinfsiz o\'yinchi' : 'O\'qituvchi'}</p>
                <p className="truncate font-display text-xl font-semibold">{me || 'Mehmon'}</p>
                <div className="mt-4 flex items-center gap-3">
                  <Flame className={`h-9 w-9 ${streak ? 'fill-[#FB923C] text-[#C2410C]' : 'text-line'}`} aria-hidden="true" />
                  <div>
                    <p className="font-display text-2xl font-semibold leading-none">{streak} kun</p>
                    <p className="mt-1 text-sm text-muted">{today ? "Bugun o'ynadingiz, seriya davom etyapti." : streak ? "Bugun bitta o'yin o'ynasangiz, seriya uzilmaydi." : "Bugun o'ynab, seriyani boshlang."}</p>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="flex items-baseline justify-between text-sm"><span className="font-semibold">Yo'l</span><span className="tabular-nums text-muted">{done}/{STAGES.length} bosqich</span></div>
                  <div className="mt-2 flex h-3 gap-1" aria-hidden="true">
                    {SECTIONS.map(sec => {
                      const list = STAGES.filter(s => s.section === sec.id);
                      const d = list.filter(s => (progress.stars[s.id] || 0) > 0).length;
                      return <span key={sec.id} className="flex-1 overflow-hidden rounded-full bg-paper"><span className="block h-full rounded-full" style={{ width: `${(d / list.length) * 100}%`, backgroundColor: sec.color }} /></span>;
                    })}
                  </div>
                </div>
                {(student || guest) && (
                  <div className="mt-5 flex gap-2">
                    {!student && <button type="button" onClick={() => navigate('/games/join')} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-line text-sm font-semibold hover:border-muted focus-visible:outline-2 focus-visible:outline-ink cursor-pointer"><Users className="h-4 w-4" aria-hidden="true" />Sinfga qo'shilish</button>}
                    <button type="button" onClick={leave} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-line text-sm font-semibold hover:border-muted focus-visible:outline-2 focus-visible:outline-ink cursor-pointer"><LogOut className="h-4 w-4" aria-hidden="true" />Chiqish</button>
                  </div>
                )}
              </div>
              {tab !== 'rank' && <LeaderboardPeek me={me} onOpen={() => setTab('rank')} />}
            </div>
          </aside>
        </div>
      )}

      {/* Telefonda pastki menyu */}
      {isPremium && (
        <nav aria-label="O'yinlar bo'limlari" className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
          <div className="mx-auto flex max-w-md">
            {TABS.map(t => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
                className={`flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink cursor-pointer ${tab === t.id ? 'text-ink' : 'text-muted'}`}>
                <span className={`flex h-8 w-12 items-center justify-center rounded-xl ${tab === t.id ? 'border-2 border-ink/25 bg-ink-soft' : ''}`}><t.icon className="h-5 w-5" aria-hidden="true" /></span>
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
