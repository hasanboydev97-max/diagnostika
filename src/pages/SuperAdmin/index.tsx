/**
 * Super Admin paneli.
 *
 * - Har bir bo'lim alohida komponent (OverviewTab, SubscriptionsTab, ...), API — api.ts.
 * - Faol bo'lim URL da (?tab=...) — sahifani yangilash yoki havolani ulashishda saqlanadi.
 * - Amaldan keyin butun sahifa qayta yuklanmaydi: o'zgargan qator lokal yangilanadi,
 *   statistika esa fonda qayta olinadi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, FileText, Award, ShieldAlert, LayoutDashboard, LogOut, Crown, RefreshCw, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { getToken, getTeacher, logout } from '../../lib/auth';
import MeshGradient from '../../components/ui/MeshGradient';
import {
  adminApi, AdminAuthError,
  type AdminOverview, type AdminResult, type AdminTeacher, type AdminTest, type Plan,
} from './api';
import OverviewTab from './OverviewTab';
import SubscriptionsTab, { type SubFilter } from './SubscriptionsTab';
import TeachersTab from './TeachersTab';
import TestsTab from './TestsTab';
import ResultsTab from './ResultsTab';

type Tab = 'overview' | 'subscriptions' | 'teachers' | 'tests' | 'results';
const TABS: Tab[] = ['overview', 'subscriptions', 'teachers', 'tests', 'results'];
const SUB_FILTERS: SubFilter[] = ['all', 'pending', 'active', 'expiring', 'expired', 'free'];

export default function SuperAdmin() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab') as Tab | null;
  const activeTab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : 'overview';
  const filterParam = params.get('filter') as SubFilter | null;
  const subFilter: SubFilter = filterParam && SUB_FILTERS.includes(filterParam) ? filterParam : 'all';

  const currentUser = useMemo(() => getTeacher() || {}, []);
  const currentUserId = String(currentUser.id || currentUser._id || '');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [teachers, setTeachers] = useState<AdminTeacher[] | null>(null);
  const [tests, setTests] = useState<AdminTest[] | null>(null);
  const [results, setResults] = useState<AdminResult[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const goTo = useCallback((tab: Tab, filter?: string) => {
    const next: Record<string, string> = { tab };
    if (filter) next.filter = filter;
    setParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setParams]);

  const handleError = useCallback((error: unknown) => {
    if (error instanceof AdminAuthError) {
      toast.error("Sessiya tugagan yoki admin huquqi yo'q. Qayta kiring.");
      navigate('/teacher/login');
      return;
    }
    toast.error(error instanceof Error ? error.message : 'Xatolik yuz berdi');
  }, [navigate]);

  /** Hammasini yuklash; har bo'lim o'zi tayyor bo'lganda ko'rinadi (biri xato bersa, qolganlari ishlaydi). */
  const loadAll = useCallback(async () => {
    setRefreshing(true);
    const tasks: Promise<unknown>[] = [
      adminApi.overview().then(setOverview),
      adminApi.teachers().then(setTeachers),
      adminApi.tests().then(setTests),
      adminApi.results().then(setResults),
    ];
    const settled = await Promise.allSettled(tasks);
    const failed = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected');
    if (failed) handleError(failed.reason);
    setUpdatedAt(new Date());
    setRefreshing(false);
  }, [handleError]);

  useEffect(() => {
    // Tezkor klient tekshiruvi — haqiqiy tekshiruv serverda (adminMiddleware)
    if (!getToken() || currentUser.role !== 'admin') {
      toast.error("Bu sahifaga kirish huquqingiz yo'q!");
      navigate('/online-tests', { replace: true });
      return;
    }
    loadAll();
  }, [currentUser.role, loadAll, navigate]);

  const refreshOverview = () => adminApi.overview().then(setOverview).catch(() => {});

  const replaceTeacher = (updated: AdminTeacher) =>
    setTeachers(list => list?.map(t => (t._id === updated._id ? { ...t, ...updated, testCount: t.testCount } : t)) ?? list);

  const handleUpdatePlan = async (t: AdminTeacher, plan: Plan, days: number) => {
    try {
      const { teacher } = await adminApi.updatePlan(t._id, plan, days);
      replaceTeacher(teacher);
      toast.success(`${t.name}: ${plan.toUpperCase()} tarifi${plan === 'free' ? '' : ` (${days} kun)`} faollashtirildi`);
      refreshOverview();
    } catch (e) {
      handleError(e);
      throw e;
    }
  };

  const handleReject = async (t: AdminTeacher) => {
    try {
      await adminApi.rejectRequest(t._id);
      replaceTeacher({ ...t, requestedPlan: null, paymentNote: '', planStatus: t.planExpiresAt && new Date(t.planExpiresAt) < new Date() ? 'expired' : 'active' });
      toast.success(`${t.name} so'rovi rad etildi`);
      refreshOverview();
    } catch (e) {
      handleError(e);
    }
  };

  const handleDelete = async (t: AdminTeacher) => {
    try {
      const { deletedTests } = await adminApi.deleteTeacher(t._id);
      setTeachers(list => list?.filter(x => x._id !== t._id) ?? list);
      setTests(list => list?.filter(x => x.teacher?.email !== t.email) ?? list);
      toast.success(`${t.name} o'chirildi (${deletedTests} ta test bilan)`);
      refreshOverview();
    } catch (e) {
      handleError(e);
    }
  };

  const pendingCount = overview?.pendingRequests
    ?? teachers?.filter(t => t.planStatus === 'pending' && t.requestedPlan).length ?? 0;

  const nav: { id: Tab; icon: typeof Users; label: string; badge?: number }[] = [
    { id: 'overview', icon: LayoutDashboard, label: 'Umumiy holat' },
    { id: 'subscriptions', icon: Crown, label: 'Tariflar & dostup', badge: pendingCount },
    { id: 'teachers', icon: Users, label: "O'qituvchilar", badge: undefined },
    { id: 'tests', icon: FileText, label: 'Barcha testlar' },
    { id: 'results', icon: Award, label: 'Natijalar' },
  ];

  return (
    <div className="min-h-screen text-[#111111] font-sans selection:bg-black selection:text-white relative overflow-x-hidden">
      <MeshGradient />

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 md:py-16 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">

          {/* ─── Yon panel ─────────────────────────────────────────────── */}
          <aside className="lg:col-span-3 lg:sticky lg:top-12 h-fit flex flex-col gap-6">
            <div>
              <button onClick={() => navigate('/online-tests')} className="text-[10px] font-semibold tracking-[0.2em] uppercase text-gray-400 hover:text-black flex items-center gap-1.5 mb-6">
                <ArrowLeft className="w-3.5 h-3.5" /> Panelga qaytish
              </button>
              <span className="text-[10px] font-semibold tracking-[0.3em] uppercase text-gray-500 flex items-center gap-2 mb-3">
                <ShieldAlert className="w-3.5 h-3.5" /> Boshqaruv
              </span>
              <h1 className="text-3xl md:text-4xl font-medium tracking-tight">Super Admin</h1>
              {currentUser.name && <p className="text-xs text-gray-400 mt-2">{currentUser.name} · {currentUser.email}</p>}
            </div>

            <nav aria-label="Bo'limlar" className="flex lg:flex-col gap-1 lg:gap-0 overflow-x-auto lg:overflow-visible -mx-4 px-4 lg:mx-0 lg:px-0 lg:border-t border-black/10">
              {nav.map(tab => {
                const isActive = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => goTo(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`shrink-0 flex items-center justify-between gap-3 rounded-full lg:rounded-none border lg:border-0 lg:border-b border-black/10 px-4 lg:px-0 py-2.5 lg:py-5 text-left transition-all duration-200 ${
                      isActive ? 'bg-black text-white lg:bg-transparent lg:text-black lg:pl-3' : 'text-gray-500 hover:text-black lg:hover:pl-1.5'
                    }`}
                  >
                    <span className="flex items-center gap-3 text-xs lg:text-sm font-semibold tracking-[0.08em] uppercase whitespace-nowrap">
                      <Icon className="w-4 h-4" strokeWidth={isActive ? 2 : 1.5} />
                      {tab.label}
                    </span>
                    {tab.badge ? (
                      <span className="bg-amber-500 text-black text-[10px] font-extrabold min-w-5 h-5 px-1.5 rounded-full flex items-center justify-center" aria-label={`${tab.badge} ta kutilayotgan so'rov`}>
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
              <button
                onClick={logout}
                className="shrink-0 flex items-center gap-3 rounded-full lg:rounded-none border lg:border-0 lg:border-b border-black/10 px-4 lg:px-0 py-2.5 lg:py-5 text-xs lg:text-sm font-semibold tracking-[0.08em] uppercase text-gray-400 hover:text-rose-600 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} /> Chiqish
              </button>
            </nav>
          </aside>

          {/* ─── Kontent ───────────────────────────────────────────────── */}
          <main className="lg:col-span-9 min-w-0">
            <div className="flex items-center justify-end gap-3 mb-6 text-xs text-gray-400">
              {updatedAt && <span className="tabular-nums">Yangilandi: {updatedAt.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</span>}
              <button
                onClick={loadAll}
                disabled={refreshing}
                className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-black border border-black/10 rounded-full px-3 py-1.5 hover:border-black/40 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Yangilash
              </button>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                {activeTab === 'overview' && (
                  <OverviewTab overview={overview} teachers={teachers || []} tests={tests || []} onNavigate={goTo} />
                )}
                {activeTab === 'subscriptions' && (
                  <SubscriptionsTab
                    teachers={teachers}
                    filter={subFilter}
                    onFilterChange={f => setParams(f === 'all' ? { tab: 'subscriptions' } : { tab: 'subscriptions', filter: f })}
                    onUpdatePlan={handleUpdatePlan}
                    onReject={handleReject}
                  />
                )}
                {activeTab === 'teachers' && <TeachersTab teachers={teachers} currentUserId={currentUserId} onDelete={handleDelete} />}
                {activeTab === 'tests' && <TestsTab tests={tests} />}
                {activeTab === 'results' && <ResultsTab results={results} />}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
}
