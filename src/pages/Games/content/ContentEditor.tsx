import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft, Plus, Pencil, Trash2, Upload, Download, Sparkles, Search, Loader2, X, Check, Database,
} from 'lucide-react';
import { getAuthHeaders, getToken } from '../../../lib/auth';
import GameIcon from '../../../components/games/ui/GameIcon';
import {
  GAME_CONTENT_DEFS, findGameDef, META_IMPORT_COLUMNS, rowToItem,
  type GameContentDef, type FieldDef,
} from './gameContentConfig';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const PAGE_SIZE = 25;

interface ContentRow {
  id: string;
  payload: Record<string, any>;
  subject: string;
  grade: number | null;
  topic: string;
  difficulty: number;
  isActive: boolean;
  visibility: 'global' | 'teacher';
  source: string;
  mine: boolean;
  editable: boolean;
}

interface Draft {
  id?: string;
  payload: Record<string, any>;
  subject: string;
  grade: string;
  topic: string;
  difficulty: number;
  isActive: boolean;
}

const DIFFICULTY_LABEL: Record<number, string> = { 1: 'Oson', 2: "O'rta", 3: 'Qiyin' };

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...getAuthHeaders(), ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || `Xatolik (${res.status})`), { data, status: res.status });
  return data as T;
}

/** Forma qiymatini payload'ga aylantirish (ro'yxat va JSON maydonlar) */
function fieldToValue(f: FieldDef, raw: string): unknown {
  if (f.kind === 'list') {
    return f.separator === 'space' ? raw.split(/\s+/).filter(Boolean) : raw.split('\n').map(s => s.trim()).filter(Boolean);
  }
  if (f.kind === 'number') return raw === '' ? undefined : Number(raw);
  if (f.kind === 'json') return JSON.parse(raw || '[]');
  return raw;
}
function valueToField(f: FieldDef, v: unknown): string {
  if (f.kind === 'list') return Array.isArray(v) ? v.join(f.separator === 'space' ? ' ' : '\n') : '';
  if (f.kind === 'json') return JSON.stringify(v ?? [], null, 2);
  return v === undefined || v === null ? '' : String(v);
}

export default function ContentEditor() {
  const navigate = useNavigate();
  const [gameId, setGameId] = useState(GAME_CONTENT_DEFS[0].id);
  const def = findGameDef(gameId);

  const [rows, setRows] = useState<ContentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ q: '', subject: '', grade: '', topic: '', mine: false });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [panel, setPanel] = useState<'none' | 'import' | 'ai'>('none');

  useEffect(() => {
    if (!getToken()) navigate('/teacher/login');
  }, [navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ gameId, page: String(page), pageSize: String(PAGE_SIZE) });
      if (filters.q) qs.set('q', filters.q);
      if (filters.subject) qs.set('subject', filters.subject);
      if (filters.grade) qs.set('grade', filters.grade);
      if (filters.topic) qs.set('topic', filters.topic);
      if (filters.mine) qs.set('mine', '1');
      const data = await api<{ items: ContentRow[]; total: number }>(`/games/content-manage?${qs}`);
      setRows(data.items);
      setTotal(data.total);
    } catch (e: any) {
      if (e.status === 401) navigate('/teacher/login');
      else toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [gameId, page, filters, navigate]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [gameId, filters]);

  const openNew = () => setDraft({ payload: def.empty(), subject: def.defaultSubject, grade: '', topic: '', difficulty: 2, isActive: true });
  const openEdit = (r: ContentRow) => setDraft({
    id: r.id, payload: { ...r.payload }, subject: r.subject, grade: r.grade ? String(r.grade) : '', topic: r.topic, difficulty: r.difficulty, isActive: r.isActive,
  });

  const remove = async (r: ContentRow) => {
    if (!window.confirm(`"${def.summary(r.payload)}" o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.`)) return;
    try {
      await api(`/games/content-manage/${r.id}`, { method: 'DELETE' });
      toast.success("O'chirildi");
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="min-h-screen bg-slate-50/50 font-sans text-zinc-900">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200/80">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => navigate('/games')} className="w-10 h-10 flex items-center justify-center rounded-xl bg-zinc-100 hover:bg-indigo-50 border border-zinc-200/60 cursor-pointer" aria-label="O'yinlarga qaytish">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm font-bold uppercase tracking-wider truncate flex items-center gap-2"><Database className="w-4 h-4 text-indigo-600" /> O'yinlar kontenti</h1>
              <p className="text-xs text-zinc-500">Qo'shgan so'z va savollaringiz deploy'siz o'yinda chiqadi</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {def.aiSupported && (
              <button onClick={() => setPanel(panel === 'ai' ? 'none' : 'ai')} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold hover:bg-zinc-50 cursor-pointer">
                <Sparkles className="w-4 h-4 text-amber-500" /> AI bilan yaratish
              </button>
            )}
            {def.importColumns && (
              <button onClick={() => setPanel(panel === 'import' ? 'none' : 'import')} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 bg-white text-xs font-semibold hover:bg-zinc-50 cursor-pointer">
                <Upload className="w-4 h-4" /> Excel/CSV import
              </button>
            )}
            <button onClick={openNew} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer">
              <Plus className="w-4 h-4" /> Qo'shish
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {/* O'yin tanlash */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {GAME_CONTENT_DEFS.map(g => (
            <button
              key={g.id}
              onClick={() => { setGameId(g.id); setPanel('none'); }}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${g.id === gameId ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white border-zinc-200 hover:border-zinc-400'}`}
            >
              <span className="inline-flex items-center gap-2"><GameIcon gameId={g.id} size="xs" />{g.title}</span>
            </button>
          ))}
        </div>

        {panel === 'import' && def.importColumns && <ImportPanel def={def} onDone={() => { setPanel('none'); load(); }} />}
        {panel === 'ai' && def.aiSupported && <AiPanel def={def} onDone={() => { setPanel('none'); load(); }} />}

        {/* Filtrlar */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <label className="col-span-2 md:col-span-2 flex items-center gap-2 px-3 py-2 bg-white border border-zinc-200 rounded-xl">
            <Search className="w-4 h-4 text-zinc-400" />
            <input value={filters.q} onChange={e => setFilters(f => ({ ...f, q: e.target.value }))} placeholder="Qidirish" className="w-full text-sm outline-none bg-transparent" />
          </label>
          <input value={filters.subject} onChange={e => setFilters(f => ({ ...f, subject: e.target.value }))} placeholder="Fan" className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-sm" />
          <select value={filters.grade} onChange={e => setFilters(f => ({ ...f, grade: e.target.value }))} className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-sm">
            <option value="">Barcha sinflar</option>
            {Array.from({ length: 11 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}-sinf</option>)}
          </select>
          <input value={filters.topic} onChange={e => setFilters(f => ({ ...f, topic: e.target.value }))} placeholder="Mavzu" className="px-3 py-2 bg-white border border-zinc-200 rounded-xl text-sm" />
          <label className="col-span-2 md:col-span-5 flex items-center gap-2 text-xs text-zinc-600 cursor-pointer w-max">
            <input type="checkbox" checked={filters.mine} onChange={e => setFilters(f => ({ ...f, mine: e.target.checked }))} /> Faqat men qo'shganlar
          </label>
        </div>

        {/* Ro'yxat */}
        <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between text-xs text-zinc-500">
            <span className="inline-flex items-center gap-2"><GameIcon gameId={def.id} size="xs" />{def.title}: <b className="text-zinc-900">{total}</b> ta element</span>
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          </div>
          {rows.length === 0 && !loading ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              Hech narsa topilmadi. <button onClick={openNew} className="font-semibold text-indigo-600 underline cursor-pointer">Birinchisini qo'shing</button>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {rows.map(r => (
                <li key={r.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm truncate ${r.isActive ? 'text-zinc-900' : 'text-zinc-400 line-through'}`}>{def.summary(r.payload)}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 flex flex-wrap gap-x-3">
                      <span>{r.subject || '—'}</span>
                      {r.grade && <span>{r.grade}-sinf</span>}
                      {r.topic && <span>{r.topic}</span>}
                      <span>{DIFFICULTY_LABEL[r.difficulty] || ''}</span>
                      <span className={r.visibility === 'global' ? 'text-indigo-600' : 'text-emerald-700'}>
                        {r.visibility === 'global' ? 'Hammaga' : r.mine ? 'Sizniki' : "O'qituvchi"}
                      </span>
                      {!r.isActive && <span className="text-amber-700">o'chirilgan</span>}
                    </p>
                  </div>
                  {r.editable && (
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => openEdit(r)} className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer" aria-label="Tahrirlash"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => remove(r)} className="p-2 rounded-lg text-zinc-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer" aria-label="O'chirish"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="px-4 py-3 border-t border-zinc-100 flex items-center justify-between text-xs">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40 cursor-pointer">Oldingi</button>
              <span className="text-zinc-500">{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(p => p + 1)} className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40 cursor-pointer">Keyingi</button>
            </div>
          )}
        </div>
      </main>

      {draft && <ItemForm def={def} draft={draft} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); load(); }} />}
    </div>
  );
}

// ─── Qo'shish / tahrirlash formasi ─────────────────────────────────────────
function ItemForm({ def, draft, onClose, onSaved }: { def: GameContentDef; draft: Draft; onClose: () => void; onSaved: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(def.fields.map(f => [f.key, valueToField(f, draft.payload[f.key])])));
  const [meta, setMeta] = useState({ subject: draft.subject, grade: draft.grade, topic: draft.topic, difficulty: draft.difficulty, isActive: draft.isActive });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    let payload: Record<string, unknown>;
    try {
      payload = Object.fromEntries(def.fields.map(f => [f.key, fieldToValue(f, values[f.key] ?? '')]));
    } catch {
      setError("JSON maydonida xato bor — qavs va qo'shtirnoqlarni tekshiring.");
      return;
    }
    const body = {
      gameId: def.id, payload,
      subject: meta.subject, grade: meta.grade ? Number(meta.grade) : null, topic: meta.topic,
      difficulty: meta.difficulty, isActive: meta.isActive,
    };
    setSaving(true);
    try {
      if (draft.id) await api(`/games/content-manage/${draft.id}`, { method: 'PUT', body: JSON.stringify(body) });
      else await api('/games/content-manage', { method: 'POST', body: JSON.stringify(body) });
      toast.success(draft.id ? 'Saqlandi' : "Qo'shildi — o'yinda darhol chiqadi");
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold flex items-center gap-2"><GameIcon gameId={def.id} size="sm" />{draft.id ? 'Tahrirlash' : "Yangi qo'shish"} — {def.title}</h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-zinc-100 cursor-pointer" aria-label="Yopish"><X className="w-4 h-4" /></button>
        </div>

        <div className="space-y-3">
          {def.fields.map(f => (
            <label key={f.key} className="block">
              <span className="block text-[11px] font-semibold text-zinc-500 mb-1">{f.label}</span>
              {f.kind === 'select' ? (
                <select value={values[f.key]} onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))} className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm">
                  {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.kind === 'textarea' || f.kind === 'json' || (f.kind === 'list' && f.separator !== 'space') ? (
                <textarea
                  value={values[f.key]}
                  onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                  rows={f.kind === 'json' ? 6 : f.count ? f.count : 3}
                  placeholder={f.placeholder}
                  className={`w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm ${f.kind === 'json' ? 'font-mono text-xs' : ''}`}
                />
              ) : (
                <input
                  type={f.kind === 'number' ? 'number' : 'text'}
                  min={f.min} max={f.max}
                  value={values[f.key]}
                  onChange={e => setValues(v => ({ ...v, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm"
                />
              )}
            </label>
          ))}

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-100">
            <label className="block"><span className="block text-[11px] font-semibold text-zinc-500 mb-1">Fan</span>
              <input value={meta.subject} onChange={e => setMeta(m => ({ ...m, subject: e.target.value }))} className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm" />
            </label>
            <label className="block"><span className="block text-[11px] font-semibold text-zinc-500 mb-1">Sinf</span>
              <select value={meta.grade} onChange={e => setMeta(m => ({ ...m, grade: e.target.value }))} className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm">
                <option value="">Barcha sinflar</option>
                {Array.from({ length: 11 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}-sinf</option>)}
              </select>
            </label>
            <label className="block"><span className="block text-[11px] font-semibold text-zinc-500 mb-1">Mavzu</span>
              <input value={meta.topic} onChange={e => setMeta(m => ({ ...m, topic: e.target.value }))} className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm" />
            </label>
            <label className="block"><span className="block text-[11px] font-semibold text-zinc-500 mb-1">Qiyinlik</span>
              <select value={meta.difficulty} onChange={e => setMeta(m => ({ ...m, difficulty: Number(e.target.value) }))} className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-sm">
                <option value={1}>Oson</option><option value={2}>O'rta</option><option value={3}>Qiyin</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer w-max">
            <input type="checkbox" checked={meta.isActive} onChange={e => setMeta(m => ({ ...m, isActive: e.target.checked }))} /> O'yinda ko'rsatilsin
          </label>
        </div>

        {error && <p className="mt-3 text-sm text-rose-600" role="alert">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-zinc-200 text-sm cursor-pointer">Bekor qilish</button>
          <button onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Saqlash
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Excel / CSV import ────────────────────────────────────────────────────
function ImportPanel({ def, onDone }: { def: GameContentDef; onDone: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ inserted: number; errors: { row: number; message: string }[] } | null>(null);
  const columns = useMemo(() => [...(def.importColumns || []), ...META_IMPORT_COLUMNS], [def]);

  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const example = def.empty();
    const exampleRow = (def.importColumns || []).map(c => {
      const [k, i] = c.key.split('.');
      const v = example[k] as any;
      return i !== undefined ? '' : Array.isArray(v) ? v.join(' ') : String(v ?? '');
    });
    const ws = XLSX.utils.aoa_to_sheet([columns.map(c => c.header), [...exampleRow, def.defaultSubject, '', '', 2]]);
    ws['!cols'] = columns.map(() => ({ wch: 22 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kontent');
    XLSX.writeFile(wb, `${def.id}_namuna.xlsx`);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setReport(null);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const rows: unknown[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false });
      // 1-qator sarlavha bo'lsa — o'tkazib yuboramiz
      const first = String(rows[0]?.[0] ?? '').toLowerCase();
      const header = String(columns[0].header).toLowerCase();
      const startIdx = first === header || /savol|so'z|davlat|karta|nomi|o'zbekcha/.test(first) ? 1 : 0;
      const dataRows = rows.slice(startIdx).filter(r => r.some(c => String(c ?? '').trim() !== ''));
      if (!dataRows.length) throw new Error("Faylda ma'lumot topilmadi");
      if (dataRows.length > 500) throw new Error("Bir martada ko'pi bilan 500 qator yuklang");

      const items = dataRows.map(r => rowToItem(def, r));
      const res = await fetch(`${API_URL}/games/content-manage/bulk`, {
        method: 'POST', headers: getAuthHeaders(), body: JSON.stringify({ gameId: def.id, items, source: 'import' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !data.errors) throw new Error(data.message || 'Import xatosi');
      const errors = (data.errors || []).map((x: { index: number; message: string }) => ({ row: x.index + startIdx + 1, message: x.message }));
      setReport({ inserted: data.inserted || 0, errors });
      if (data.inserted) toast.success(`${data.inserted} ta element qo'shildi`);
    } catch (err: any) {
      toast.error(err.message || "Faylni o'qib bo'lmadi");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
      <h3 className="text-sm font-semibold">Excel / CSV dan ommaviy import — {def.title}</h3>
      <p className="text-xs text-zinc-500 leading-relaxed">
        Ustunlar tartibi: {columns.map(c => c.header).join(' · ')}. Oxirgi 4 ta ustun ixtiyoriy. Xato qatorlar o'tkazib yuboriladi va raqami ko'rsatiladi.
      </p>
      <div className="flex flex-wrap gap-2">
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} />
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Fayl tanlash
        </button>
        <button onClick={downloadTemplate} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold cursor-pointer">
          <Download className="w-4 h-4" /> Namuna fayl
        </button>
      </div>
      {report && (
        <div className="text-xs space-y-1">
          <p className="text-emerald-700 font-semibold">{report.inserted} ta qo'shildi</p>
          {report.errors.length > 0 && (
            <ul className="text-rose-700 max-h-40 overflow-y-auto">
              {report.errors.map(er => <li key={er.row}>{er.row}-qator: {er.message}</li>)}
            </ul>
          )}
          <button onClick={onDone} className="mt-1 underline cursor-pointer">Ro'yxatni yangilash</button>
        </div>
      )}
    </div>
  );
}

// ─── AI takliflari (tasdiqlangandan keyingina saqlanadi) ────────────────────
function AiPanel({ def, onDone }: { def: GameContentDef; onDone: () => void }) {
  const [form, setForm] = useState({ topic: '', subject: def.defaultSubject, grade: '', count: 20 });
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<{ payload: any; subject: string; topic: string; grade: number | null; difficulty: number }[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');

  const generate = async () => {
    setError('');
    if (!form.topic.trim()) { setError('Mavzuni kiriting'); return; }
    setBusy(true);
    try {
      const data = await api<{ suggestions: typeof suggestions }>('/games/content-manage/ai-suggest', {
        method: 'POST',
        body: JSON.stringify({ gameId: def.id, topic: form.topic, subject: form.subject, grade: form.grade ? Number(form.grade) : null, count: form.count }),
      });
      setSuggestions(data.suggestions);
      setPicked(new Set(data.suggestions.map((_, i) => i)));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveSelected = async () => {
    const items = suggestions.filter((_, i) => picked.has(i));
    if (!items.length) { setError('Kamida bittasini tanlang'); return; }
    setBusy(true);
    try {
      const data = await api<{ inserted: number }>('/games/content-manage/bulk', {
        method: 'POST', body: JSON.stringify({ gameId: def.id, items, source: 'ai' }),
      });
      toast.success(`${data.inserted} ta element saqlandi`);
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-amber-500" /> AI takliflari — {def.title}</h3>
      <p className="text-xs text-zinc-500">AI takliflarni faqat ko'rsatadi. Siz tasdiqlagan elementlargina bazaga yoziladi — har birini tekshirib chiqing.</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <input value={form.topic} onChange={e => setForm(f => ({ ...f, topic: e.target.value }))} placeholder="Mavzu (masalan: Hayvonlar)" className="col-span-2 px-3 py-2 border border-zinc-200 rounded-xl text-sm" />
        <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="Fan" className="px-3 py-2 border border-zinc-200 rounded-xl text-sm" />
        <select value={form.grade} onChange={e => setForm(f => ({ ...f, grade: e.target.value }))} className="px-3 py-2 border border-zinc-200 rounded-xl text-sm">
          <option value="">Sinf</option>
          {Array.from({ length: 11 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}-sinf</option>)}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={generate} disabled={busy} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
          {busy && !suggestions.length ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {form.count} ta taklif olish
        </button>
        {suggestions.length > 0 && (
          <button onClick={saveSelected} disabled={busy} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer">
            <Check className="w-4 h-4" /> Tanlanganlarni saqlash ({picked.size})
          </button>
        )}
      </div>
      {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
      {suggestions.length > 0 && (
        <ul className="divide-y divide-zinc-100 border border-zinc-100 rounded-xl max-h-80 overflow-y-auto">
          {suggestions.map((s, i) => (
            <li key={i} className="px-3 py-2">
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1" checked={picked.has(i)} onChange={e => setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
                <span>
                  {def.summary(s.payload)}
                  {Array.isArray(s.payload.options) && <span className="block text-xs text-zinc-500">{s.payload.options.join(' · ')}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
