import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminResult } from './api';
import { formatDate, matchesQuery } from './api';
import { SectionHeader, SearchInput, FilterChips, EmptyState, TableSkeleton, Th, ShowMore } from './ui';
import { useVisibleCount } from './helpers';

type TypeFilter = 'all' | 'online' | 'diagnostic';

export default function ResultsTab({ results }: { results: AdminResult[] | null }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<TypeFilter>('all');

  const filtered = useMemo(() => (results || []).filter(r =>
    (type === 'all' || r.type === type) &&
    matchesQuery(query, r.studentName, r.test?.title, r.testId, r.id, r.teacher?.name)), [results, query, type]);

  const counts = useMemo(() => ({
    all: results?.length || 0,
    online: results?.filter(r => r.type === 'online').length || 0,
    diagnostic: results?.filter(r => r.type === 'diagnostic').length || 0,
  }), [results]);

  const avg = filtered.length ? Math.round(filtered.reduce((s, r) => s + r.percent, 0) / filtered.length) : null;
  const { visible, hasMore, showMore } = useVisibleCount(filtered.length, 50, `${query}|${type}`);

  return (
    <div>
      <SectionHeader title="Test natijalari" hint={avg !== null ? `O'rtacha natija: ${avg}% (${filtered.length} ta)` : undefined}>
        <SearchInput value={query} onChange={setQuery} placeholder="O'quvchi, test yoki ustoz..." />
      </SectionHeader>

      <FilterChips<TypeFilter>
        value={type}
        onChange={setType}
        options={[
          { id: 'all', label: 'Barchasi', count: counts.all },
          { id: 'online', label: 'Onlayn', count: counts.online },
          { id: 'diagnostic', label: 'Diagnostika', count: counts.diagnostic },
        ]}
      />

      {!results ? <TableSkeleton /> : filtered.length === 0 ? <EmptyState message="Hech qanday natija topilmadi." /> : (
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left whitespace-nowrap border-collapse">
            <thead>
              <tr>
                <Th>O'quvchi</Th>
                <Th>Test</Th>
                <Th>Ustoz</Th>
                <Th>Sana</Th>
                <Th align="right">Natija</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, visible).map((r, idx) => {
                const href = r.type === 'diagnostic' ? `/summary/${encodeURIComponent(r.id || '')}` : `/online-tests/results/${encodeURIComponent(r.id || r._id)}`;
                return (
                  <tr key={r._id || idx} className="border-b border-black/10 hover:bg-black/[0.02]">
                    <td className="py-4 pr-6">
                      <Link to={href} className="font-medium text-base capitalize hover:underline underline-offset-4">{r.studentName || '—'}</Link>
                    </td>
                    <td className="py-4 pr-6">
                      <div className="text-sm font-medium max-w-[280px] truncate" title={r.test?.title}>{r.test?.title || 'Onlayn test'}</div>
                      <div className="text-[11px] font-mono text-gray-500 uppercase">
                        {r.type === 'diagnostic' ? 'Diagnostika' : 'Onlayn'} · #{r.testId || r.id}
                      </div>
                    </td>
                    <td className="py-4 pr-6 text-sm text-gray-500">{r.teacher?.name || '—'}</td>
                    <td className="py-4 pr-6 text-sm text-gray-500 tabular-nums">{formatDate(r.createdAt)}</td>
                    <td className="py-4 pr-2 text-right">
                      <span className={`text-2xl font-medium tracking-tight tabular-nums ${r.percent >= 70 ? 'text-black' : r.percent >= 50 ? 'text-gray-500' : 'text-rose-500'}`}>
                        {r.percent}<span className="text-sm font-normal text-gray-500 ml-0.5">%</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ShowMore hasMore={hasMore} onClick={showMore} shown={visible} total={filtered.length} />
        </div>
      )}
    </div>
  );
}
