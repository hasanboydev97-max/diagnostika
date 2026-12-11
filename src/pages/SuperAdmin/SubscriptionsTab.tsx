import { useMemo, useState } from 'react';
import { Check, X, Pencil } from 'lucide-react';
import type { AdminTeacher, Plan, SubState } from './api';
import { daysLeft, formatDate, matchesQuery, subscriptionState } from './api';
import {
  SectionHeader, SearchInput, FilterChips, EmptyState, TableSkeleton, Th, PlanBadge, StateBadge,
  Dialog, ShowMore,
} from './ui';
import { useVisibleCount, btn } from './helpers';

export type SubFilter = 'all' | SubState;

interface Props {
  teachers: AdminTeacher[] | null;
  filter: SubFilter;
  onFilterChange: (f: SubFilter) => void;
  onUpdatePlan: (t: AdminTeacher, plan: Plan, days: number) => Promise<void>;
  onReject: (t: AdminTeacher) => Promise<void>;
}

const DURATIONS = [
  { days: 30, label: '1 oy' },
  { days: 90, label: '3 oy' },
  { days: 180, label: '6 oy' },
  { days: 365, label: '1 yil' },
];

const ORDER: Record<SubState, number> = { pending: 0, expiring: 1, expired: 2, active: 3, free: 4 };

export default function SubscriptionsTab({ teachers, filter, onFilterChange, onUpdatePlan, onReject }: Props) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminTeacher | null>(null);
  const [rejecting, setRejecting] = useState<AdminTeacher | null>(null);

  const rows = useMemo(() => (teachers || [])
    .filter(t => t.role !== 'admin')
    .map(t => ({ t, state: subscriptionState(t) }))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state]), [teachers]);

  const counts = useMemo(() => {
    const c: Record<SubFilter, number> = { all: rows.length, pending: 0, active: 0, expiring: 0, expired: 0, free: 0 };
    rows.forEach(r => c[r.state]++);
    return c;
  }, [rows]);

  const filtered = rows.filter(r =>
    (filter === 'all' || r.state === filter || (filter === 'active' && r.state === 'expiring')) &&
    matchesQuery(query, r.t.name, r.t.email, r.t.paymentNote));

  const { visible, hasMore, showMore } = useVisibleCount(filtered.length, 50, `${filter}|${query}`);

  return (
    <div>
      <SectionHeader title="Obuna va dostup" hint="To'lov so'rovlarini tasdiqlash, rad etish va tariflarni muddat bilan boshqarish.">
        <SearchInput value={query} onChange={setQuery} placeholder="Ism, email yoki chek..." />
      </SectionHeader>

      <FilterChips<SubFilter>
        value={filter}
        onChange={onFilterChange}
        options={[
          { id: 'all', label: 'Barchasi', count: counts.all },
          { id: 'pending', label: 'Kutilmoqda', count: counts.pending },
          { id: 'active', label: 'Faol', count: counts.active + counts.expiring },
          { id: 'expiring', label: 'Tugayapti', count: counts.expiring },
          { id: 'expired', label: 'Tugagan', count: counts.expired },
          { id: 'free', label: 'Bepul', count: counts.free },
        ]}
      />

      {!teachers ? <TableSkeleton /> : filtered.length === 0 ? (
        <EmptyState message={filter === 'pending' ? "Yangi to'lov so'rovlari yo'q." : 'Hech narsa topilmadi.'} />
      ) : (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left whitespace-nowrap border-collapse">
            <thead>
              <tr>
                <Th>Foydalanuvchi</Th>
                <Th>Tarif</Th>
                <Th>Muddat</Th>
                <Th>So'rov / chek</Th>
                <Th>Holat</Th>
                <Th align="right">Amallar</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visible).map(({ t, state }) => {
                const left = daysLeft(t.planExpiresAt);
                return (
                  <tr key={t._id} className={`border-b border-black/10 hover:bg-black/[0.02] ${state === 'pending' ? 'bg-amber-500/[0.04]' : ''}`}>
                    <td className="py-4 pr-6">
                      <div className="font-medium text-base">{t.name}</div>
                      <div className="text-xs font-mono text-gray-500">{t.email}</div>
                    </td>
                    <td className="py-4 pr-6"><PlanBadge plan={t.plan} /></td>
                    <td className="py-4 pr-6 text-sm tabular-nums">
                      {t.plan === 'free' || !t.planExpiresAt ? <span className="text-gray-300">—</span> : (
                        <>
                          <div>{formatDate(t.planExpiresAt)}</div>
                          <div className={`text-xs ${left !== null && left < 0 ? 'text-rose-600' : left !== null && left <= 7 ? 'text-orange-600' : 'text-gray-500'}`}>
                            {left === null ? '' : left < 0 ? `${-left} kun oldin tugagan` : `${left} kun qoldi`}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-4 pr-6">
                      {t.requestedPlan ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-semibold uppercase">{t.requestedPlan}</span>
                          <span className="text-[11px] font-mono text-gray-500 max-w-[220px] truncate" title={t.paymentNote || ''}>
                            {t.paymentNote || <span className="text-gray-300">Chek biriktirilmagan</span>}
                          </span>
                        </div>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-4 pr-6"><StateBadge state={state} /></td>
                    <td className="py-4 pr-2">
                      <div className="flex items-center justify-end gap-2">
                        {state === 'pending' && (
                          <>
                            <button className={`${btn.primary} flex items-center gap-1.5`} onClick={() => setEditing(t)}>
                              <Check className="w-3.5 h-3.5" /> Tasdiqlash
                            </button>
                            <button className={btn.icon} onClick={() => setRejecting(t)} aria-label={`${t.name} so'rovini rad etish`} title="Rad etish">
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {state !== 'pending' && (
                          <button className={`${btn.secondary} flex items-center gap-1.5`} onClick={() => setEditing(t)}>
                            <Pencil className="w-3.5 h-3.5" /> {state === 'expired' || state === 'expiring' ? 'Uzaytirish' : "O'zgartirish"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ShowMore hasMore={hasMore} onClick={showMore} shown={visible} total={filtered.length} />
        </div>
      )}

      <PlanDialog teacher={editing} onClose={() => setEditing(null)} onSubmit={onUpdatePlan} />

      <Dialog open={!!rejecting} title="So'rovni rad etish" onClose={() => setRejecting(null)}>
        {rejecting && (
          <RejectBody teacher={rejecting} onCancel={() => setRejecting(null)} onConfirm={async () => {
            await onReject(rejecting);
            setRejecting(null);
          }} />
        )}
      </Dialog>
    </div>
  );
}

function RejectBody({ teacher, onCancel, onConfirm }: { teacher: AdminTeacher; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p className="text-sm text-gray-600 mb-6">
        <b className="text-black">{teacher.name}</b> ning <b className="uppercase">{teacher.requestedPlan}</b> tarifi so'rovi rad etiladi.
        Joriy tarifi (<span className="uppercase">{teacher.plan}</span>) o'zgarmaydi.
      </p>
      <div className="flex justify-end gap-3">
        <button className={btn.secondary} onClick={onCancel}>Bekor qilish</button>
        <button className={btn.danger} data-autofocus disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>
          {busy ? 'Saqlanmoqda...' : 'Rad etish'}
        </button>
      </div>
    </>
  );
}

function PlanDialog({ teacher, onClose, onSubmit }: {
  teacher: AdminTeacher | null; onClose: () => void; onSubmit: Props['onUpdatePlan'];
}) {
  return (
    <Dialog open={!!teacher} title={teacher?.planStatus === 'pending' ? "To'lovni tasdiqlash" : "Tarifni o'zgartirish"} onClose={onClose}>
      {teacher && <PlanForm key={teacher._id} teacher={teacher} onClose={onClose} onSubmit={onSubmit} />}
    </Dialog>
  );
}

function PlanForm({ teacher, onClose, onSubmit }: { teacher: AdminTeacher; onClose: () => void; onSubmit: Props['onUpdatePlan'] }) {
  const initialPlan: Plan = teacher.requestedPlan || (teacher.plan === 'free' ? 'standard' : teacher.plan);
  const [plan, setPlan] = useState<Plan>(initialPlan);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);

  const newExpiry = plan === 'free' ? null : new Date(Date.now() + days * 86400000).toISOString();

  return (
    <form
      onSubmit={async e => {
        e.preventDefault();
        setBusy(true);
        try {
          await onSubmit(teacher, plan, days);
          onClose();
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="mb-6">
        <div className="font-medium">{teacher.name}</div>
        <div className="text-xs font-mono text-gray-500">{teacher.email}</div>
        {teacher.paymentNote && (
          <div className="mt-3 text-xs bg-black/[0.03] border border-black/10 rounded-lg px-3 py-2">
            <span className="text-gray-400">Chek: </span><span className="font-mono">{teacher.paymentNote}</span>
          </div>
        )}
      </div>

      <fieldset className="mb-5">
        <legend className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-2">Tarif</legend>
        <div className="grid grid-cols-3 gap-2">
          {(['free', 'standard', 'premium'] as Plan[]).map(p => (
            <label key={p} className={`text-center cursor-pointer text-xs font-semibold uppercase tracking-wider py-2.5 rounded-xl border transition-colors ${
              plan === p ? 'bg-black text-white border-black' : 'border-black/10 hover:border-black/40'
            }`}>
              <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
              {p}
            </label>
          ))}
        </div>
      </fieldset>

      {plan !== 'free' && (
        <fieldset className="mb-5">
          <legend className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-2">Muddat</legend>
          <div className="grid grid-cols-4 gap-2">
            {DURATIONS.map(d => (
              <label key={d.days} className={`text-center cursor-pointer text-xs font-semibold py-2.5 rounded-xl border transition-colors ${
                days === d.days ? 'bg-black text-white border-black' : 'border-black/10 hover:border-black/40'
              }`}>
                <input type="radio" name="days" value={d.days} checked={days === d.days} onChange={() => setDays(d.days)} className="sr-only" />
                {d.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <p className="text-xs text-gray-500 mb-6">
        {plan === 'free'
          ? 'Foydalanuvchi bepul tarifga o\'tkaziladi, pullik imkoniyatlar yopiladi.'
          : <>Amal qilish muddati: <b className="text-black">{formatDate(newExpiry)}</b> gacha (bugundan boshlab).</>}
      </p>

      <div className="flex justify-end gap-3">
        <button type="button" className={btn.secondary} onClick={onClose}>Bekor qilish</button>
        <button type="submit" className={btn.primary} disabled={busy}>{busy ? 'Saqlanmoqda...' : 'Saqlash'}</button>
      </div>
    </form>
  );
}
