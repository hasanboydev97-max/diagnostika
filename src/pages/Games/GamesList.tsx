import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchCurrentTeacher, getToken } from '../../lib/auth';
import { Crown, ArrowLeft, Gamepad2, ChevronRight, Grid, Map, Database, Users, Trophy, LogOut } from 'lucide-react';
import QuestLevelMap from '../../components/games/QuestLevelMap';
import GameIcon from '../../components/games/ui/GameIcon';
import { GAMES, CATEGORY_STYLE } from '../../components/games/ui/gameCatalog';
import {
  verifyGameClassSession, clearGameClassSession, fetchClassLeaderboard, getGuestName, type GameClassSession,
} from '../../lib/gameClass';


const GamesList = () => {
  const navigate = useNavigate();
  const [teacher, setTeacher] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'all' | 'math' | 'logic' | 'languages'>('all');
  const [viewMode, setViewMode] = useState<'map' | 'grid'>('map');
  // Sinf kodi bilan kirgan o'quvchi (o'qituvchi hisobisiz)
  const [student, setStudent] = useState<GameClassSession | null>(null);
  // Sinfsiz o'ynayotgan o'quvchi (faqat ism-familiya)
  const [guest, setGuest] = useState('');
  const [classBoard, setClassBoard] = useState<Awaited<ReturnType<typeof fetchClassLeaderboard>> | null>(null);

  useEffect(() => {
    if (getToken()) {
      fetchCurrentTeacher().then(fresh => { setTeacher(fresh); setLoading(false); });
      return;
    }
    // O'qituvchi emas: sinf sessiyasi bo'lsa — o'quvchi rejimi, aks holda sinf kodi bilan kirish sahifasi
    verifyGameClassSession().then(s => {
      if (!s) {
        const g = getGuestName();
        if (!g) { navigate('/games/join'); return; }
        setGuest(g);
        setLoading(false);
        return;
      }
      setStudent(s);
      setLoading(false);
    });
  }, [navigate]);

  const leaveClass = () => {
    clearGameClassSession();
    navigate('/games/join');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50/50 font-sans">
        <div className="w-10 h-10 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // O'quvchi sinfga kira olgan bo'lsa, server o'qituvchisining premium tarifini allaqachon tekshirgan
  // Sinfsiz o'quvchi ham o'ynay oladi (natijalari o'qituvchi hisobotiga tushmaydi)
  const isPremium = teacher?.plan === 'premium' || Boolean(student) || Boolean(guest);
  const isLearner = Boolean(student || guest);

  const filteredGames = GAMES.filter(g => activeCategory === 'all' || g.category === activeCategory);

  return (
    <div className="min-h-screen bg-slate-50/50 font-sans text-zinc-900 selection:bg-indigo-600 selection:text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200/80 shadow-xs">
        {/* Telefonda tablar sarlavha ostidagi alohida qatorga tushadi (375px da qirqilmasligi uchun) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 lg:py-0 lg:h-16 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={() => (isLearner ? leaveClass() : navigate('/online-tests'))}
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-100 hover:bg-indigo-50 text-zinc-700 hover:text-indigo-600 transition-colors border border-zinc-200/60 hover:border-indigo-200"
              title={isLearner ? 'Chiqish' : 'Ortga qaytish'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shadow-xs">
                <Gamepad2 className="w-5 h-5" strokeWidth={2} />
              </div>
              <h1 className="text-sm font-bold text-zinc-900 tracking-wider uppercase truncate">
                O'yinlar Portali
              </h1>
            </div>
            {getToken() && (
              <div className="ml-auto sm:ml-2 flex shrink-0 gap-1.5">
                <button
                  onClick={() => navigate('/games/classes')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                  title="Sinf kodi, o'quvchilar hisoboti va reyting"
                >
                  <Users className="w-4 h-4" />
                  <span className="hidden sm:inline">Sinflar</span>
                </button>
                <button
                  onClick={() => navigate('/games/content')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
                  title="O'yinlar uchun so'z va savollarni boshqarish"
                >
                  <Database className="w-4 h-4" />
                  <span className="hidden sm:inline">Kontent</span>
                </button>
              </div>
            )}
          </div>

          {/* Mode Switcher */}
          <div className="flex w-full lg:w-auto bg-zinc-100 p-1 rounded-xl border border-zinc-200/80">
            <button
              onClick={() => setViewMode('map')}
              className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'map'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap"><span className="sm:hidden">Xarita</span><span className="hidden sm:inline">Sarguzasht Xaritasi</span></span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`flex-1 lg:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'grid'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">Barcha o'yinlar</span>
            </button>
          </div>
        </div>
      </header>

      {/* O'quvchi (sinf kodi bilan kirgan) uchun panel */}
      {student && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-white border border-indigo-100 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <p className="text-sm font-semibold truncate">{student.name}</p>
              <p className="text-xs text-zinc-500">{student.className} sinfi · javoblaringiz o'qituvchingizga ko'rinadi</p>
            </div>
            <button
              onClick={() => (classBoard ? setClassBoard(null) : fetchClassLeaderboard().then(setClassBoard))}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
            >
              <Trophy className="w-4 h-4" /> Sinf reytingi
            </button>
            <button onClick={leaveClass} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold cursor-pointer">
              <LogOut className="w-4 h-4" /> Chiqish
            </button>
            {classBoard && (
              <ol className="w-full divide-y divide-zinc-100 text-sm border-t border-zinc-100 pt-2">
                {classBoard.length === 0 && <li className="py-2 text-zinc-500">Hali natijalar yo'q — birinchi bo'ling!</li>}
                {classBoard.slice(0, 10).map(r => (
                  <li key={`${r.rank}-${r.name}`} className={`py-1.5 flex items-center gap-3 ${r.me ? 'font-semibold text-indigo-700' : ''}`}>
                    <span className="w-6 text-right font-mono text-zinc-500">{r.rank}</span>
                    <span className="flex-1 truncate">{r.name}</span>
                    <span>{r.correct} to'g'ri</span>
                    <span className="w-12 text-right text-zinc-500">{r.accuracy}%</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Sinfsiz o'quvchi uchun panel */}
      {guest && !student && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="bg-white border border-indigo-100 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <p className="text-sm font-semibold truncate">{guest}</p>
              <p className="text-xs text-zinc-500">Sinfsiz o'yinchi · natijalaringiz faqat shu telefonda</p>
            </div>
            <button onClick={() => navigate('/games/join')} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold cursor-pointer">
              <Users className="w-4 h-4" /> Sinfga qo'shilish
            </button>
            <button onClick={leaveClass} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold cursor-pointer">
              <LogOut className="w-4 h-4" /> Chiqish
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        {!isPremium ? (
          <div className="max-w-xl mx-auto text-center my-12 bg-white border border-amber-200/80 p-8 md:p-12 rounded-3xl shadow-xl shadow-amber-500/5">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-5 shadow-xs">
              <Crown className="w-8 h-8" strokeWidth={2} />
            </div>
            <h2 className="text-2xl md:text-3xl font-bold mb-3 text-zinc-900 tracking-tight">Premium Obuna Zarur</h2>
            <p className="text-zinc-600 text-sm mb-8 leading-relaxed max-w-md mx-auto">
              Ta'limiy o'yinlar modulidan foydalanish va o'quvchilaringiz darslarini interaktiv o'yinlar bilan boyitish uchun Premium tarifiga o'ting.
            </p>
            <button
              onClick={() => navigate('/')}
              className="bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs uppercase tracking-wider px-8 py-3.5 rounded-xl transition-all shadow-sm shadow-amber-500/20 w-full"
            >
              Tarifni O'zgartirish
            </button>
          </div>
        ) : (
          <div>
            {viewMode === 'map' ? (
              <QuestLevelMap />
            ) : (
              <div>
                {/* Title Section */}
                <div className="mb-10 max-w-2xl">
                  <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-zinc-900 mb-3">
                    Interaktiv Ta'limiy O'yinlar
                  </h1>
                  <p className="text-zinc-600 text-xs md:text-sm font-medium border-l-3 border-indigo-500 pl-4 leading-relaxed">
                    Dars mazmunini teranlashtirish va o'quvchilar mantiqiy hamda tanqidiy fikrlashini rivojlantiruvchi o'yinlar ekotizimi.
                  </p>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-2.5 mb-10 flex-wrap">
                  {[
                    { id: 'all', label: 'Barchasi' },
                    { id: 'math', label: CATEGORY_STYLE.math.label },
                    { id: 'logic', label: CATEGORY_STYLE.logic.label },
                    { id: 'languages', label: CATEGORY_STYLE.languages.label },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveCategory(tab.id as any)}
                      className={`rounded-xl px-4 py-2.5 text-xs font-semibold tracking-wider transition-all ${
                        activeCategory === tab.id
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                          : 'bg-white text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80 border border-zinc-200/80 shadow-xs'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* O'yinlar to'ri */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 items-stretch pb-16">
                  {filteredGames.map(game => (
                    <button
                      key={game.id}
                      onClick={() => navigate(game.route)}
                      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 text-left
                        shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-300 cursor-pointer
                        hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_18px_40px_-18px_rgba(15,23,42,0.25)]
                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      {/* Kategoriya rangidagi yumshoq nur */}
                      <span className={`pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br ${game.gradient} opacity-[0.08] blur-2xl transition-opacity group-hover:opacity-[0.16]`} />
                      <div className="relative flex items-start justify-between gap-3">
                        <GameIcon gameId={game.id} size="lg" />
                        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${CATEGORY_STYLE[game.category].soft}`}>
                          {game.tag}
                        </span>
                      </div>
                      <h3 className="relative mt-5 text-lg font-semibold tracking-tight text-slate-900">{game.title}</h3>
                      <p className="relative mt-1.5 flex-1 text-sm leading-relaxed text-slate-500">{game.tagline}</p>
                      <span className={`relative mt-5 inline-flex items-center gap-1 text-sm font-semibold ${game.accent}`}>
                        O'ynash
                        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default GamesList;
