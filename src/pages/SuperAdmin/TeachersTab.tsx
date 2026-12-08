import { useMemo, useState } from 'react';
import { Trash2, ArrowUpDown } from 'lucide-react';
import type { AdminTeacher } from './api';
import { formatDate, matchesQuery, subscriptionState } from './api';
import { SectionHeader, SearchInput, EmptyState, TableSkeleton, Th, PlanBadge, StateBadge, Dialog, ShowMore } from './ui';
import { useVisibleCount, btn } from './helpers';

type Sort = 'newest' | 'tests' | 'name';

interface Props {
  teachers: AdminTeacher[] | null;
  currentUserId?: string;
  onDelete: (t: AdminTeacher) => Promise<void>;
}

export default function TeachersTab({ teachers, currentUserId, onDelete }: Props) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [deleting, setDeleting] = useState<AdminTeacher | null>(null);

  const filtered = useMemo(() => {
    const list = (teachers || []).filter(t => matchesQuery(query, t.name, t.email, t.subject, t.phone, t.schoolName));
    if (sort === 'tests') return [...list].sort((a, b) => b.testCount - a.testCount);
    if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list; // server allaqachon eng yangisi birinchi tartibda beradi
  }, [teachers, query, sort]);

  const { visible, hasMore, showMore } = useVisibleCount(filtered.length, 50, `${query}|${sort}`);

  return (
    <div>
      <SectionHeader title="O'qituvchilar boshqaruvi">
        <div className="flex items-end gap-4 w-full md:w-auto">
          <label className="flex items-center gap-1.5 text-xs text-gray-500 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span className="sr-only">Saralash</span>
            <select value={sort} onChange={e => setSort(e.target.value as Sort)} className="bg-transparent border-b border-black/20 pb-1 focus:outline-none focus:border-black text-black">
              <option value="newest">Eng yangi</option>
              <option value="tests">Testlar soni</option>
              <option value="name">Ism (A–Z)</option>
            </select>
          </label>
          <SearchInput value={query} onChange={setQuery} placeholder="Ism, email, fan..." />
        </div>
      </SectionHeader>

      {!teachers ? <TableSkeleton /> : filtered.length === 0 ? <EmptyState message="Hech qanday o'qituvchi topilmadi." /> : (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left whitespace-nowrap border-collapse">
            <thead>
              <tr>
                <Th>Ustoz</Th>
                <Th>Fan / maktab</Th>
                <Th>Tarif</Th>
                <Th>Testlar</Th>
                <Th>Ro'yxatdan o'tgan</Th>
                <Th align="right">Amal</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visible).map(t => {
                const isSelf = t._id === currentUserId;
                return (
                  <tr key={t._id} className="border-b border-black/10 hover:bg-black/[0.02]">
                    <td className="py-4 pr-6">
                      <div className="font-medium text-base flex items-center gap-2">
                        {t.name}
                        {t.role === 'admin' && <span className="text-[9px] uppercase tracking-widest font-bold bg-black text-white px-1.5 py-0.5 rounded">Admin</span>}
                        {isSelf && <span className="text-[9px] uppercase tracking-widest text-gray-400">(siz)</span>}
                      </div>
                      <div className="text-xs font-mono text-gray-400">{t.email}</div>
                      {t.phone && <div className="text-xs text-gray-400 tabular-nums">{t.phone}</div>}
                    </td>
                    <td className="py-4 pr-6 text-sm">
                      <div className="text-gray-700">{t.subject || '—'}</div>
                      {t.schoolName && <div className="text-xs text-gray-400 max-w-[200px] truncate">{t.schoolName}</div>}
                    </td>
                    <td className="py-4 pr-6">
                      <div className="flex items-center gap-2">
                        <PlanBadge plan={t.plan} />
                        {t.role !== 'admin' && subscriptionState(t) === 'pending' && <StateBadge state="pending" />}
                      </div>
                    </td>
                    <td className="py-4 pr-6 text-lg font-medium tabular-nums">{t.testCount}</td>
                    <td className="py-4 pr-6 text-sm text-gray-500 tabular-nums">{formatDate(t.createdAt)}</td>
                    <td className="py-4 pr-2 text-right">
                      {t.role === 'admin' || isSelf ? <span className="text-gray-300 text-xs">—</span> : (
                        <button
                          onClick={() => setDeleting(t)}
                          className={`${btn.icon} hover:!text-rose-600 hover:!border-rose-200 hover:bg-rose-50`}
                          aria-label={`${t.name} ni o'chirish`}
                          title="O'chirish"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ShowMore hasMore={hasMore} onClick={showMore} shown={visible} total={filtered.length} />
        </div>
      )}

      <Dialog open={!!deleting} title="O'qituvchini o'chirish" onClose={() => setDeleting(null)}>
        {deleting && <DeleteForm key={deleting._id} teacher={deleting} onCancel={() => setDeleting(null)} onConfirm={async () => { await onDelete(deleting); setDeleting(null); }} />}
      </Dialog>
    </div>
  );
}

/** Qaytarib bo'lmaydigan amal — tasdiqlash uchun email qo'lda yoziladi. */
function DeleteForm({ teacher, onCancel, onConfirm }: { teacher: AdminTeacher; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().toLowerCase() === teacher.email.toLowerCase();

  return (
    <form onSubmit={async e => {
      e.preventDefault();
      if (!ok) return;
      setBusy(true);
      try { await onConfirm(); } finally { setBusy(false); }
    }}>
      <div className="text-sm text-gray-600 mb-5 space-y-2">
        <p><b className="text-black">{teacher.name}</b> hisobi va unga tegishli <b className="text-black">{teacher.testCount} ta test</b> butunlay o'chiriladi.</p>
        <p className="text-rose-600 font-medium">Bu amalni ortga qaytarib bo'lmaydi.</p>
      </div>
      <label className="block text-xs text-gray-500 mb-2">
        Tasdiqlash uchun emailni yozing: <span className="font-mono text-black select-all">{teacher.email}</span>
      </label>
      <input
        value={typed}
        onChange={e => setTyped(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className="w-full border border-black/15 rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-black mb-6"
      />
      <div className="flex justify-end gap-3">
        <button type="button" className={btn.secondary} onClick={onCancel}>Bekor qilish</button>
        <button type="submit" className={btn.danger} disabled={!ok || busy}>{busy ? "O'chirilmoqda..." : "O'chirish"}</button>
      </div>
    </form>
  );
}
