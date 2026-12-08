import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AdminOverview, AdminTeacher, AdminTest, Plan } from './api';
import { formatDate } from './api';
import { SectionHeader, TableSkeleton } from './ui';

type Tab = 'subscriptions' | 'teachers' | 'tests' | 'results';

interface Props {
  overview: AdminOverview | null;
  teachers: AdminTeacher[];
  tests: AdminTest[];
  onNavigate: (tab: Tab, filter?: string) => void;
}

function Kpi({ label, value, sub, onClick, highlight }: {
  label: string; value: number | string; sub?: string; onClick?: () => void; highlight?: boolean;
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={`text-left flex flex-col gap-1.5 p-5 rounded-2xl border transition-colors ${
        highlight ? 'border-amber-500/40 bg-amber-500/5' : 'border-black/10 bg-white/60'
      } ${onClick ? 'hover:border-black/40 group' : ''}`}
    >
      <span className="text-[10px] font-semibold tracking-[0.15em] uppercase text-gray-500 flex items-center justify-between">
        {label}
        {onClick && <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />}
      </span>
      <span className="text-3xl md:text-4xl font-medium tracking-tight tabular-nums">{value}</span>
      {sub && <span className="text-xs text-gray-400">{sub}</span>}
    </Comp>
  );
}

/** 14 kunlik faollik: bitta qator (bitta rang), hover'da aniq qiymat. */
function ActivityChart({ data }: { data: AdminOverview['activity'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map(d => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  const H = 120;

  const label = (iso: string) => {
    const [, m, d] = iso.split('-');
    return `${d}.${m}`;
  };

  return (
    <div>
      <div className="flex items-baseline justify-between mb-4">
        <h3 className="text-[10px] font-semibold tracking-[0.3em] uppercase text-gray-500">Natijalar · oxirgi 14 kun</h3>
        <span className="text-sm text-gray-500 tabular-nums">Jami: <b className="text-black font-semibold">{total}</b></span>
      </div>

      <div className="relative" style={{ height: H + 24 }}>
        {/* Gorizontal yordamchi chiziqlar */}
        {[0, 0.5, 1].map(f => (
          <div key={f} className="absolute left-0 right-0 border-t border-black/5" style={{ top: H - H * f }} />
        ))}

        <div className="absolute inset-x-0 top-0 flex items-end gap-[2px]" style={{ height: H }} onMouseLeave={() => setHover(null)}>
          {data.map((d, i) => {
            const h = d.count === 0 ? 2 : Math.max(4, (d.count / max) * H);
            return (
              <div
                key={d.date}
                className="flex-1 h-full flex items-end cursor-default"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                tabIndex={0}
                aria-label={`${label(d.date)}: ${d.count} ta natija`}
              >
                <div
                  className={`w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-black' : d.count ? 'bg-neutral-700' : 'bg-black/10'}`}
                  style={{ height: h }}
                />
              </div>
            );
          })}
        </div>

        {/* Tooltip */}
        {hover !== null && (
          <div
            className="absolute -translate-x-1/2 -translate-y-full bg-black text-white text-xs rounded-lg px-2.5 py-1.5 pointer-events-none whitespace-nowrap shadow-lg z-10"
            style={{
              left: `${((hover + 0.5) / data.length) * 100}%`,
              top: H - Math.max(4, (data[hover].count / max) * H) - 6,
            }}
          >
            <span className="text-white/60">{label(data[hover].date)}</span> · <b className="tabular-nums">{data[hover].count}</b> ta
          </div>
        )}

        {/* X o'qi: faqat har 2-kun yorlig'i */}
        <div className="absolute inset-x-0 bottom-0 flex gap-[2px] text-[10px] text-gray-400 tabular-nums">
          {data.map((d, i) => (
            <span key={d.date} className="flex-1 text-center">{i % 2 === 1 || i === data.length - 1 ? label(d.date) : ''}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function PlanDistribution({ plans, total }: { plans: Record<Plan, number>; total: number }) {
  const rows: { id: Plan; label: string }[] = [
    { id: 'premium', label: 'Premium' },
    { id: 'standard', label: 'Standard' },
    { id: 'free', label: 'Free' },
  ];
  return (
    <div>
      <h3 className="text-[10px] font-semibold tracking-[0.3em] uppercase text-gray-500 mb-4">Tariflar taqsimoti</h3>
      <div className="flex flex-col gap-4">
        {rows.map(r => {
          const n = plans[r.id] || 0;
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <div key={r.id}>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="font-medium">{r.label}</span>
                <span className="text-gray-500 tabular-nums">{n} <span className="text-gray-300">· {pct}%</span></span>
              </div>
              <div className="h-2 rounded-full bg-black/5 overflow-hidden">
                <div className="h-full rounded-full bg-neutral-800" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function OverviewTab({ overview, teachers, tests, onNavigate }: Props) {
  if (!overview) return <TableSkeleton rows={5} />;
  const paying = (overview.plans.standard || 0) + (overview.plans.premium || 0);

  return (
    <div className="flex flex-col gap-12">
      <div>
        <SectionHeader title="Statistika" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <Kpi
            label="To'lov so'rovlari"
            value={overview.pendingRequests}
            sub={overview.pendingRequests ? 'Tasdiqlash kutilmoqda' : 'Yangi so\'rov yo\'q'}
            highlight={overview.pendingRequests > 0}
            onClick={() => onNavigate('subscriptions', 'pending')}
          />
          <Kpi
            label="Obunasi tugayapti"
            value={overview.expiringSoon}
            sub="Keyingi 7 kun ichida"
            onClick={() => onNavigate('subscriptions', 'expiring')}
          />
          <Kpi label="Pullik obunalar" value={paying} sub={`${overview.teachers} ta foydalanuvchidan`} onClick={() => onNavigate('subscriptions', 'active')} />
          <Kpi label="O'qituvchilar" value={overview.teachers} sub={`+${overview.newTeachers7d} oxirgi 7 kunda`} onClick={() => onNavigate('teachers')} />
          <Kpi label="Testlar" value={overview.tests} onClick={() => onNavigate('tests')} />
          <Kpi
            label="Natijalar"
            value={overview.results}
            sub={`${overview.onlineResults} onlayn · ${overview.diagnosticResults} diagnostika`}
            onClick={() => onNavigate('results')}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
        <div className="lg:col-span-3"><ActivityChart data={overview.activity} /></div>
        <div className="lg:col-span-2"><PlanDistribution plans={overview.plans} total={overview.teachers} /></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <RecentList
          title="So'nggi testlar"
          empty="Testlar mavjud emas."
          onMore={() => onNavigate('tests')}
          items={tests.slice(0, 5).map(t => ({ key: t._id, primary: t.title, secondary: t.teacher?.name || "Noma'lum", meta: formatDate(t.createdAt) }))}
        />
        <RecentList
          title="So'nggi o'qituvchilar"
          empty="O'qituvchilar mavjud emas."
          onMore={() => onNavigate('teachers')}
          items={teachers.slice(0, 5).map(t => ({ key: t._id, primary: t.name, secondary: t.email, meta: t.role === 'admin' ? 'Admin' : formatDate(t.createdAt) }))}
        />
      </div>
    </div>
  );
}

function RecentList({ title, items, empty, onMore }: {
  title: string; empty: string; onMore: () => void;
  items: { key: string; primary: string; secondary: string; meta: string }[];
}) {
  return (
    <div>
      <div className="flex items-center justify-between border-b border-black/10 pb-3">
        <h3 className="text-[10px] font-semibold tracking-[0.3em] uppercase text-gray-500">{title}</h3>
        <button onClick={onMore} className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 hover:text-black">Barchasi →</button>
      </div>
      {items.length === 0 ? (
        <p className="text-gray-400 py-8 text-sm">{empty}</p>
      ) : (
        items.map(i => (
          <div key={i.key} className="border-b border-black/10 py-4 flex justify-between items-center gap-4">
            <div className="min-w-0">
              <div className="font-medium truncate">{i.primary}</div>
              <div className="text-xs text-gray-500 truncate">{i.secondary}</div>
            </div>
            <span className="text-xs text-gray-400 whitespace-nowrap tabular-nums">{i.meta}</span>
          </div>
        ))
      )}
    </div>
  );
}
