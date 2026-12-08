import { useMemo, useState } from 'react';
import type { AdminTest } from './api';
import { formatDate, matchesQuery } from './api';
import { SectionHeader, SearchInput, EmptyState, TableSkeleton, Th, ShowMore } from './ui';
import { useVisibleCount } from './helpers';

export default function TestsTab({ tests }: { tests: AdminTest[] | null }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(
    () => (tests || []).filter(t => matchesQuery(query, t.title, t.id, t.subject, t.teacher?.name, t.teacher?.email)),
    [tests, query],
  );
  const { visible, hasMore, showMore } = useVisibleCount(filtered.length, 50, query);

  return (
    <div>
      <SectionHeader title="Barcha testlar">
        <SearchInput value={query} onChange={setQuery} placeholder="Test nomi, ID yoki ustoz..." />
      </SectionHeader>

      {!tests ? <TableSkeleton /> : filtered.length === 0 ? <EmptyState message="Hech qanday test topilmadi." /> : (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left whitespace-nowrap border-collapse">
            <thead>
              <tr>
                <Th>Test</Th>
                <Th>O'qituvchi</Th>
                <Th>Savollar</Th>
                <Th align="right">Sana</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visible).map(t => (
                <tr key={t._id} className="border-b border-black/10 hover:bg-black/[0.02]">
                  <td className="py-4 pr-6">
                    <div className="font-medium text-base flex items-center gap-2 max-w-[360px]">
                      <span className="truncate" title={t.title}>{t.title}</span>
                      {t.isDiagnostic && <span className="text-[9px] uppercase tracking-widest font-bold border border-black/20 px-1.5 py-0.5 rounded shrink-0">Diagnostika</span>}
                    </div>
                    <div className="text-[11px] font-mono text-gray-400 uppercase">#{t.id}{t.grade ? ` · ${t.grade}-sinf` : ''}</div>
                  </td>
                  <td className="py-4 pr-6">
                    <div className="text-sm font-medium">{t.teacher?.name || "Noma'lum"}</div>
                    <div className="text-xs text-gray-400">{t.teacher?.subject || t.subject || ''}</div>
                  </td>
                  <td className="py-4 pr-6 text-lg font-medium tabular-nums">{t.questionCount}</td>
                  <td className="py-4 pr-2 text-right text-sm text-gray-500 tabular-nums">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ShowMore hasMore={hasMore} onClick={showMore} shown={visible} total={filtered.length} />
        </div>
      )}
    </div>
  );
}
