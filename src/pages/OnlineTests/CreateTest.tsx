import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Sparkles, Plus, Trash2, Loader2, Save, Settings2, FileText, Upload, Table, Camera, RefreshCw, Download } from 'lucide-react';
import { toast } from 'sonner';
import FormattedText from '../../components/FormattedText';
import { getAuthHeaders, getToken, getTeacher } from '../../lib/auth';
import MeshGradient from '../../components/ui/MeshGradient';
import MagicButton from '../../components/MagicButton';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/** Har bir savolga barqaror React kaliti (_key) — o'chirish/qayta tartiblashda tahrir holati aralashmasin */
const newKey = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : `k_${Date.now()}_${Math.random().toString(36).slice(2)}`;
const withKey = (q: any) => ({ ...q, _key: q?._key || newKey() });

/** Excel'dagi "to'g'ri javob" katagini variant matniga aylantiradi; tushunilmasa '' qaytaradi */
function resolveExcelAnswer(raw: unknown, options: string[]): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  const exact = options.find(o => o.trim().toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  const letter = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const idx = ['A', 'B', 'C', 'D'].indexOf(letter);
  if (idx >= 0) return options[idx] || '';
  const num = Number(letter);
  if (Number.isInteger(num) && num >= 1 && num <= options.length) return options[num - 1];
  return '';
}

export default function CreateTest() {
  const navigate = useNavigate();
  const location = useLocation();
  const teacher = getTeacher();
  const [title, setTitle] = useState('');
  const [subject] = useState(teacher?.subject || '');
  const [hasTimeLimit, setHasTimeLimit] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [mode, setMode] = useState<'ai' | 'manual' | 'ocr' | 'excel'>('excel');
  const [ocrText, setOcrText] = useState('');
  const [ocrImage, setOcrImage] = useState<string | null>(null);
  
  useEffect(() => {
    if (!getToken()) {
      navigate('/teacher/login');
      return;
    }
  }, [navigate]);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState('');
  const [questionCount, setQuestionCount] = useState<number | string>(15);
  const [grade, setGrade] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [language, setLanguage] = useState('o\'zbek');
  const [questionStyle, setQuestionStyle] = useState('mixed');
  const [avoidPreviousTests, setAvoidPreviousTests] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [questions, setQuestions] = useState<any[]>(() => {
    const st = location.state as any;
    return (st?.importedQuestions || []).map(withKey);
  });

  // ── Qoralama: sahifa yangilansa yoki tasodifan chiqib ketilsa ish yo'qolmasin ──
  const DRAFT_KEY = `create_test_draft_${teacher?.id || teacher?._id || 'anon'}`;
  const savedRef = useRef(false);
  const draftLoadedRef = useRef(false);

  useEffect(() => {
    if (draftLoadedRef.current) return;
    draftLoadedRef.current = true;
    if ((location.state as any)?.importedQuestions?.length) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || (!d.title && !(d.questions?.length))) return;
      setTitle(d.title || '');
      setDurationMinutes(d.durationMinutes || '');
      setHasTimeLimit(Boolean(d.hasTimeLimit));
      setStartTime(d.startTime || '');
      setEndTime(d.endTime || '');
      setQuestions((d.questions || []).map(withKey));
      toast.info(`Saqlanmagan qoralama tiklandi (${d.questions?.length || 0} ta savol)`, {
        duration: 8000,
        action: {
          label: 'Tozalash',
          onClick: () => {
            localStorage.removeItem(DRAFT_KEY);
            setTitle(''); setDurationMinutes(''); setHasTimeLimit(false); setStartTime(''); setEndTime(''); setQuestions([]);
          },
        },
      });
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftLoadedRef.current || savedRef.current) return;
    const isEmpty = !title.trim() && questions.length === 0;
    try {
      if (isEmpty) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, durationMinutes, hasTimeLimit, startTime, endTime, questions }));
    } catch { /* localStorage to'lgan — e'tiborsiz */ }
  }, [DRAFT_KEY, title, durationMinutes, hasTimeLimit, startTime, endTime, questions]);

  // Saqlanmagan savollar bor bo'lsa, sahifani yopishdan oldin brauzer ogohlantiradi
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (savedRef.current || questions.length === 0) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [questions.length]);

  // Savolni o'zgarmas (immutable) tarzda yangilash
  const updateQuestion = (qIndex: number, patch: (q: any) => any) => {
    setQuestions(prev => prev.map((q, i) => (i === qIndex ? patch(q) : q)));
  };

  const handleGenerate = async () => {
    if (!subject.trim()) {
      toast.error('Fan nomi bo\'lishi shart');
      return;
    }
    setGenerating(true);
    const toastId = toast.loading('AI savollaringizni tuzmoqda (15-20 soniya kuting)...');
    
    try {
      const payload = {
        subject,
        topic,
        questionCount,
        grade,
        difficulty,
        language,
        questionStyle,
        avoidPreviousTests
      };
      
      const res = await fetch(`${API_URL}/online-tests/generate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      
      if (data.questions) {
        const fresh = (data.questions as any[]).map(withKey);
        // Mavjud savollar o'chirilmaydi — yangi savollar ro'yxat oxiriga qo'shiladi
        setQuestions(prev => [...prev, ...fresh]);
        toast.success(
          questions.length > 0 ? `${fresh.length} ta yangi savol qo'shildi` : 'Savollar yaratildi',
          { id: toastId }
        );
      } else {
        toast.error(data.error || 'Failed to generate questions.', { id: toastId });
      }
    } catch (error) {
      console.error(error);
      toast.error('Network error during generation.', { id: toastId });
    } finally {
      setGenerating(false);
    }
  };

  // Bitta yoqmagan savolni butun testni qayta yaratmasdan AI bilan almashtirish
  const [regeneratingIndex, setRegeneratingIndex] = useState<number | null>(null);
  const handleRegenerateQuestion = async (qIndex: number) => {
    if (!subject.trim()) {
      toast.error("Savolni qayta yaratish uchun fan nomini kiriting");
      return;
    }
    setRegeneratingIndex(qIndex);
    const toastId = toast.loading(`${qIndex + 1}-savol qayta yaratilmoqda...`);
    try {
      const res = await fetch(`${API_URL}/online-tests/generate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          subject,
          topic: topic || questions[qIndex]?.topic || '',
          questionCount: 1,
          grade,
          difficulty,
          language,
          questionStyle,
          avoidPreviousTests,
        })
      });
      const data = await res.json();
      const fresh = Array.isArray(data.questions) ? data.questions[0] : null;
      if (!res.ok || !fresh) throw new Error(data.error || "Yangi savol yaratilmadi");
      setQuestions(prev => prev.map((q, i) => (i === qIndex ? { ...fresh, _key: q._key || newKey() } : q)));
      toast.success(`${qIndex + 1}-savol almashtirildi`, { id: toastId });
    } catch (error: any) {
      toast.error(error.message || 'Tarmoq xatosi', { id: toastId });
    } finally {
      setRegeneratingIndex(null);
    }
  };

  const handleOcrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setOcrImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerateOcr = async () => {
    if (teacher?.plan !== 'premium') {
      toast.error('Hujjat va Rasmdan (OCR) test yaratish faqat Premium tarifda mavjud! Tarifni oshiring.');
      return;
    }
    if (!ocrText.trim() && !ocrImage) {
      toast.error('Iltimos, matn yoki hujjat mazmunini (rasm) kiriting.');
      return;
    }
    setGenerating(true);
    const toastId = toast.loading('Hujjat/Rasm tahlil qilinmoqda va test yaratilmoqda...');
    try {
      const payload: any = { rawText: ocrText, questionCount };
      if (ocrImage) {
         const base64Data = ocrImage.split(',')[1];
         const mimeType = ocrImage.split(';')[0].split(':')[1];
         payload.imageBase64 = base64Data;
         payload.imageMimeType = mimeType;
      }

      const res = await fetch(`${API_URL}/online-tests/generate-ocr`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.questions) {
        setQuestions(prev => [...prev, ...(data.questions as any[]).map(withKey)]);
        toast.success('Hujjatdan test muvaffaqiyatli yaratildi!', { id: toastId });
        setOcrText('');
        setOcrImage(null);
      } else {
        toast.error(data.error || 'Hujjatdan test yaratishda xatolik.', { id: toastId });
      }
    } catch (err: any) {
      toast.error(err.message || 'Xatolik yuz berdi', { id: toastId });
    } finally {
      setGenerating(false);
    }
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setGenerating(true);
    const toastId = toast.loading('Fayl tahlil qilinmoqda...');
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target?.result;
        // Dymamically import xlsx to keep bundle light
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Export to array of arrays
        const rows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        const newQuestions: any[] = [];
        const skippedRows: number[] = [];      // savol yoki variantlari to'liq emas
        const unresolvedRows: number[] = [];   // to'g'ri javob aniqlanmadi — o'qituvchi belgilashi kerak
        // 1-qator sarlavha bo'lsa (masalan "Savol", "Variant") — o'tkazib yuboramiz
        const headerText = rows[0] ? rows[0].join('').toLowerCase() : '';
        const startIdx = (headerText.includes('savol') || headerText.includes('variant')) ? 1 : 0;

        for (let i = startIdx; i < rows.length; i++) {
          const row = rows[i];
          const excelRow = i + 1;
          if (!row || row.every(c => String(c ?? '').trim() === '')) continue; // bo'sh qator

          const questionText = String(row[0] ?? '').trim();
          const options = [1, 2, 3, 4].map(c => String(row[c] ?? '').trim());
          if (!questionText || options.some(o => !o)) {
            skippedRows.push(excelRow);
            continue;
          }

          const correctOption = resolveExcelAnswer(row[5], options);
          if (!correctOption) unresolvedRows.push(excelRow);

          newQuestions.push(withKey({
            questionText,
            options,
            correctOption,
            type: 'multiple_choice'
          }));
        }

        const fmt = (list: number[]) => list.slice(0, 10).join(', ') + (list.length > 10 ? ' ...' : '');
        if (newQuestions.length > 0) {
          setQuestions(prev => [...prev, ...newQuestions]);
          toast.success(`${newQuestions.length} ta savol import qilindi`, { id: toastId });
          if (unresolvedRows.length > 0) {
            toast.warning(
              `${unresolvedRows.length} ta savolda to'g'ri javob aniqlanmadi (Excel qatorlari: ${fmt(unresolvedRows)}). Ularni ro'yxatda qo'lda belgilang.`,
              { duration: 12000 }
            );
          }
          if (skippedRows.length > 0) {
            toast.warning(
              `${skippedRows.length} ta qator o'tkazib yuborildi — savol yoki 4 ta variantdan biri bo'sh (qatorlar: ${fmt(skippedRows)}).`,
              { duration: 12000 }
            );
          }
        } else {
          toast.error(
            skippedRows.length > 0
              ? `Savol topilmadi: ${skippedRows.length} ta qatorda savol yoki variantlar to'liq emas.`
              : 'Fayldan hech qanday savol topilmadi. Formatni tekshiring.',
            { id: toastId }
          );
        }
      } catch (err) {
        console.error(err);
        toast.error('Faylni o\'qishda xatolik yuz berdi.', { id: toastId });
      } finally {
        setGenerating(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => {
      toast.error('Faylni o\'qishda xatolik yuz berdi.', { id: toastId });
      setGenerating(false);
    };
    reader.readAsArrayBuffer(file);
  };

  // Namuna Excel faylini yuklab olish (to'g'ri ustunlar tartibi bilan)
  const downloadExcelTemplate = async () => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet([
      ['Savol', 'A variant', 'B variant', 'C variant', 'D variant', "To'g'ri javob (A/B/C/D)"],
      ["O'zbekiston poytaxti qaysi shahar?", 'Samarqand', 'Toshkent', 'Buxoro', 'Xiva', 'B'],
      ['2 + 2 * 2 = ?', '8', '6', '4', '10', 'B'],
    ]);
    ws['!cols'] = [{ wch: 45 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Savollar');
    XLSX.writeFile(wb, 'test_namuna.xlsx');
  };

  const handleSave = async () => {
    if (!title.trim()) {
      return toast.error('Test sarlavhasini kiriting.');
    }
    if (!subject.trim()) {
      return toast.error('Fan nomi kiritilmagan.');
    }
    if (questions.length === 0) {
      return toast.error('Kamida 1 ta savol qo\'shing.');
    }
    
    // Validate questions
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText?.trim()) return toast.error(`${i + 1}-savol matni bo'sh.`);
      if (!q.correctOption) return toast.error(`${i + 1}-savol uchun to'g'ri javobni belgilang.`);
      if (q.options.some((opt: string) => !opt?.trim())) return toast.error(`${i + 1}-savoldagi ba'zi variantlar bo'sh.`);
      const normalized = q.options.map((opt: string) => opt.trim().toLowerCase());
      if (new Set(normalized).size !== normalized.length) {
        return toast.error(`${i + 1}-savolda bir xil variantlar bor — har bir variant boshqacha bo'lishi kerak.`);
      }
      if (!q.options.includes(q.correctOption)) return toast.error(`${i + 1}-savol uchun to'g'ri javobni qayta belgilang.`);
    }

    if (durationMinutes !== '' && durationMinutes !== null) {
      const d = Number(durationMinutes);
      if (!Number.isInteger(d) || d < 1 || d > 600) {
        return toast.error("Vaqt limiti 1 dan 600 daqiqagacha butun son bo'lishi kerak.");
      }
    }

    if (hasTimeLimit) {
      if (!startTime || !endTime) return toast.error('Iltimos, boshlanish va tugash vaqtlarini kiriting.');
      if (new Date(startTime) >= new Date(endTime)) return toast.error('Tugash vaqti boshlanishidan keyin bo\'lishi kerak.');
    }

    setSaving(true);
    const id = 'test_' + Date.now().toString();
    const testData = {
      id,
      title,
      subject,
      questions: questions.map(({ _key, ...q }) => q),
      durationMinutes: durationMinutes ? Number(durationMinutes) : null,
      startTime: hasTimeLimit ? new Date(startTime).toISOString() : null,
      endTime: hasTimeLimit ? new Date(endTime).toISOString() : null,
      createdAt: new Date().toISOString()
    };
    try {
      const res = await fetch(`${API_URL}/online-tests`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(testData)
      });
      
      if (!res.ok) {
        // Server dan kelgan haqiqiy xato xabarini o'qiymiz
        let errMsg = `Saqlashda xatolik (${res.status})`;
        try {
          const errData = await res.json();
          errMsg = errData.details?.[0]?.message || errData.error || errMsg;
        } catch {
          // JSON parse xatosi - default xabar qoladi
        }
        throw new Error(errMsg);
      }
      
      const resData = await res.json();
      // Test saqlandi — qoralama endi kerak emas
      savedRef.current = true;
      localStorage.removeItem(DRAFT_KEY);
      
      try {
        const { downloadDesktopShortcut } = await import('../../lib/shortcut');
        downloadDesktopShortcut(resData.id, title);
        toast.success('Test yaratildi! Ish stolingizga yorliq (shortcut) yuklab olindi.', { duration: 5000 });
      } catch (err) {
        console.error("Shortcut yuklashda xatolik:", err);
        toast.success('Test muvaffaqiyatli saqlandi!');
      }

      navigate(`/online-tests/details/${resData.id}`);
    } catch (error: any) {
      console.error('Save error:', error);
      toast.error(error.message || 'Testni saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const addManualQuestion = () => {
    setQuestions(prev => [...prev, withKey({
      questionText: '',
      options: ['', '', '', ''],
      correctOption: '',
      type: 'multiple_choice'
    })]);
  };

  return (
    <div className="min-h-screen relative font-sans text-[#111111] overflow-x-hidden bg-[#fdfdfd] pb-24">
      <MeshGradient />
      
      {/* Header */}
      <header className="border-b border-white/50 bg-white/60 backdrop-blur-xl sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 md:px-6 h-14 flex items-center justify-between">
          <button 
            onClick={() => navigate('/online-tests')}
            className="flex items-center gap-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
          >
            <ArrowLeft size={14} />
            Orqaga
          </button>
          <div className="text-sm font-semibold tracking-tight">Yangi Test Yaratish</div>
          <div className="scale-[0.85] origin-right">
            <MagicButton
              onClick={handleSave}
              disabled={saving}
              loading={saving}
              label="Saqlash"
              icon={<Save />}
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 md:px-6 py-6 md:py-8 relative z-20">
        
        {/* Settings Section */}
        <section className="mb-10 bg-white/60 backdrop-blur-xl border border-white/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-2xl p-4 md:p-8">
          <div className="flex items-center gap-2 mb-6 border-b border-white/50 pb-4">
            <Settings2 size={18} className="text-zinc-600" />
            <h2 className="text-base font-semibold">Test Sozlamalari</h2>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
            <div>
              <label htmlFor="createtest-field-1" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Test Nomi</label>
              <input id="createtest-field-1" 
                type="text" 
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full px-4 py-3 bg-white/60 backdrop-blur-md border border-white/50 rounded-xl text-sm placeholder-zinc-400 focus:outline-none focus:border-white focus:bg-white/80 transition-all shadow-sm"
                placeholder="Masalan: Tarixdan choraklik imtihon"
              />
            </div>
            <div>
              <label htmlFor="createtest-field-2" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Fan</label>
              <input id="createtest-field-2" 
                type="text" 
                value={subject}
                disabled
                className="w-full px-4 py-3 bg-zinc-50/50 backdrop-blur-md border border-white/50 rounded-xl text-sm text-zinc-500 cursor-not-allowed shadow-sm"
              />
            </div>
            <div>
              <label htmlFor="createtest-field-3" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Vaqt Limiti (daqiqa)</label>
              <input id="createtest-field-3" 
                type="number"
                min="1"
                max="600"
                step="1"
                value={durationMinutes}
                onChange={e => setDurationMinutes(e.target.value)}
                className="w-full px-4 py-3 bg-white/60 backdrop-blur-md border border-white/50 rounded-xl text-sm placeholder-zinc-400 focus:outline-none focus:border-white focus:bg-white/80 transition-all shadow-sm"
                placeholder="Bo'sh qolsa cheklanmagan"
              />
            </div>
          </div>
          
          <div className="mt-5">
            <label className="flex items-center gap-2 cursor-pointer w-max">
              <input 
                type="checkbox" 
                checked={hasTimeLimit}
                onChange={e => setHasTimeLimit(e.target.checked)}
                className="w-4 h-4 text-zinc-900 border-zinc-300 rounded focus:ring-zinc-900"
              />
              <span className="text-xs font-medium text-zinc-700">Mavjudlik vaqtini belgilash (Ochilish/Yopilish)</span>
            </label>
            
            {hasTimeLimit && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 bg-zinc-50/50 p-4 border border-zinc-200 rounded-md">
                <div>
                  <label htmlFor="createtest-field-4" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Boshlanish</label>
                  <input id="createtest-field-4" 
                    type="datetime-local" 
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:border-zinc-400 transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="createtest-field-5" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Tugash</label>
                  <input id="createtest-field-5" 
                    type="datetime-local" 
                    value={endTime}
                    onChange={e => setEndTime(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded text-xs focus:outline-none focus:border-zinc-400 transition-colors"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Builder Mode Selector */}
        <div role="tablist" aria-label="Savollarni kiritish usuli" className="flex bg-zinc-100 p-1 rounded-xl w-full max-w-[600px] mb-6 gap-1 overflow-x-auto">
          <button
            onClick={() => setMode('excel')}
            role="tab"
            aria-selected={mode === 'excel'}
            className={`flex-1 min-w-[120px] text-xs font-semibold uppercase tracking-wider py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'excel' ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/50' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Table size={14} /> Excel Import
          </button>
          <button
            onClick={() => setMode('ai')}
            role="tab"
            aria-selected={mode === 'ai'}
            className={`flex-1 min-w-[120px] text-xs font-semibold uppercase tracking-wider py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'ai' ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/50' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Sparkles size={14} /> AI Mavzuli
          </button>
          <button
            onClick={() => setMode('ocr')}
            role="tab"
            aria-selected={mode === 'ocr'}
            className={`flex-1 min-w-[120px] text-xs font-semibold uppercase tracking-wider py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'ocr' ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/50' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <FileText size={14} /> OCR <span className="text-xs px-1.5 py-0.5 bg-amber-100 text-amber-700 font-bold rounded">PRO</span>
          </button>
          <button
            onClick={() => setMode('manual')}
            role="tab"
            aria-selected={mode === 'manual'}
            className={`flex-1 min-w-[120px] text-xs font-semibold uppercase tracking-wider py-2 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'manual' ? 'bg-white text-zinc-900 shadow-sm border border-zinc-200/50' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Plus size={14} /> Qo'lda kiritish
          </button>
        </div>

        {/* Excel Import Form */}
        {mode === 'excel' && (
          <div className="bg-white border border-zinc-200 p-6 rounded-2xl mb-8 shadow-sm text-center">
            <div className="mx-auto w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mb-4">
              <Table size={24} />
            </div>
            <h3 className="text-base font-semibold text-zinc-900 tracking-tight mb-2">Excel orqali savollarni yuklash</h3>
            <p className="text-sm text-zinc-500 mb-6 max-w-lg mx-auto leading-relaxed">
              50-100 ta savolni bir soniyada yuklang. Excel faylingiz quyidagi tartibda bo'lishi kerak:
            </p>
            
            <div tabIndex={0} role="region" aria-label="Excel fayl namunasi" className="bg-zinc-50 border border-zinc-100 rounded-xl p-4 text-left max-w-xl mx-auto mb-6 text-xs overflow-x-auto shadow-inner focus-visible:outline-2 focus-visible:outline-ink">
              <table className="w-full text-zinc-600 border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 text-zinc-900 uppercase tracking-wider text-xs">
                    <th className="p-2 font-bold text-left">A ustun</th>
                    <th className="p-2 font-bold text-left">B ustun</th>
                    <th className="p-2 font-bold text-left">C ustun</th>
                    <th className="p-2 font-bold text-left">D ustun</th>
                    <th className="p-2 font-bold text-left">E ustun</th>
                    <th className="p-2 font-bold text-left">F ustun</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2">Savol matni</td>
                    <td className="p-2">A variant</td>
                    <td className="p-2">B variant</td>
                    <td className="p-2">C variant</td>
                    <td className="p-2">D variant</td>
                    <td className="p-2 font-medium text-emerald-700">To'g'ri javob harfi (A/B/C/D)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <input 
              type="file" 
              accept=".xlsx, .xls, .csv" 
              ref={fileInputRef}
              onChange={handleExcelUpload}
              className="hidden" 
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={generating}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-zinc-900 text-white text-xs font-semibold uppercase tracking-wider rounded-xl hover:bg-zinc-800 disabled:opacity-50 transition-colors focus:outline-none shadow-md"
            >
              {generating ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {generating ? 'Fayl o\'qilmoqda...' : 'Excel faylni tanlash'}
            </button>
            <div className="mt-3">
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-900 underline underline-offset-4 cursor-pointer"
              >
                <Download size={13} /> Namuna faylni yuklab olish
              </button>
            </div>
          </div>
        )}

        {/* AI Mavzuli Form */}
        {mode === 'ai' && (
          <div className="bg-white border border-zinc-200 p-6 rounded-2xl mb-8 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="text-zinc-900" size={16} />
              <h3 className="text-sm font-semibold text-zinc-900 uppercase tracking-wider">AI Savollar Generatsiyasi</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
              <div>
                <label htmlFor="createtest-field-6" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Aniq mavzu (Ixtiyoriy)</label>
                <input id="createtest-field-6" 
                  type="text" 
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                  placeholder="masalan: 2-Jahon urushi yoki Trigonometriya"
                />
              </div>
              <div>
                <label htmlFor="createtest-field-7" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Savollar soni</label>
                <input id="createtest-field-7" 
                  type="number" 
                  min="1" max="100"
                  value={questionCount}
                  onChange={e => {
                    const val = e.target.value;
                    setQuestionCount(val === '' ? '' : Number(val));
                  }}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                />
              </div>
              <div>
                <label htmlFor="createtest-field-8" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Sinf (Ixtiyoriy)</label>
                <select id="createtest-field-8" 
                  value={grade}
                  onChange={e => setGrade(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                >
                  <option value="">Aralash (Barcha sinflar)</option>
                  {[...Array(11)].map((_, i) => (
                    <option key={i+1} value={`${i+1}-sinf`}>{i+1}-sinf</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="createtest-field-9" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Qiyinlik darajasi</label>
                <select id="createtest-field-9" 
                  value={difficulty}
                  onChange={e => setDifficulty(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                >
                  <option value="">Aralash (Oson, O'rta, Qiyin)</option>
                  <option value="Oson">Oson (Boshlang'ich tushunchalar)</option>
                  <option value="O'rtacha">O'rtacha (Standart masalalar)</option>
                  <option value="Qiyin">Qiyin (Murakkab, mantiqiy fikrlash)</option>
                  <option value="Olimpiada darajasi">Olimpiada darajasi</option>
                </select>
              </div>
              <div>
                <label htmlFor="createtest-field-10" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Savol Uslubi (Format)</label>
                <select id="createtest-field-10" 
                  value={questionStyle}
                  onChange={e => setQuestionStyle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                >
                  <option value="mixed">Aralash (Standart nazariy va amaliy)</option>
                  <option value="code">💻 Amaliy kodli (Code snippet & Natijani topish)</option>
                  <option value="case_study">🧩 Real vaziyatli (Hayotiy keyslar & Muammolar)</option>
                  <option value="troubleshooting">🔍 Xatolarni topish (Bug Hunter / Debugging)</option>
                  <option value="conceptual">💡 Chuqur taqqoslash & Tushunchalar (Deep Concepts)</option>
                </select>
              </div>
              <div>
                <label htmlFor="createtest-field-11" className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">Test Tili</label>
                <select id="createtest-field-11" 
                  value={language}
                  onChange={e => setLanguage(e.target.value)}
                  className="w-full px-4 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:border-zinc-400 focus:bg-white transition-colors"
                >
                  <option value="o'zbek">O'zbek (Uzbek)</option>
                  <option value="rus">Rus (Russian)</option>
                  <option value="ingliz">Ingliz (English)</option>
                  <option value="qozoq">Qozoq (Kazakh)</option>
                  <option value="tojik">Tojik (Tajik)</option>
                </select>
              </div>

              <div className="md:col-span-2 pt-1">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none bg-blue-50/60 hover:bg-blue-50 px-3.5 py-2.5 rounded-xl border border-blue-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={avoidPreviousTests}
                    onChange={e => setAvoidPreviousTests(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-semibold text-blue-950 block">
                      Avvalgi haftalardagi test savollarini takrorlamaslik (O'tgan testlar xotirasi)
                    </span>
                    <span className="text-xs text-blue-700/80">
                      AI sizning shu fandan o'tgan haftalarda tuzgan barcha testlaringizni tekshirib, 100% yangi savollar beradi.
                    </span>
                  </div>
                </label>
              </div>
            </div>
            <button
              onClick={handleGenerate}
              disabled={generating || !subject.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-zinc-900 text-white text-xs font-semibold uppercase tracking-wider rounded-xl hover:bg-zinc-800 disabled:opacity-50 transition-colors focus:outline-none shadow-md"
            >
              {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {generating ? 'Yaratilmoqda...' : 'Savollarni yaratish'}
            </button>
          </div>
        )}

        {/* OCR / Hujjat va Rasmdan Test Yaratish (Premium 👑) */}
        {mode === 'ocr' && (
          <div className="bg-white border border-zinc-200 p-6 rounded-2xl mb-8 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <FileText className="text-amber-500" size={16} />
                <h3 className="text-sm font-bold text-zinc-900 uppercase tracking-wider">Hujjatdan (OCR) Test Yaratish</h3>
              </div>
              <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-zinc-900 text-amber-400 uppercase tracking-wider shadow-sm border border-amber-400/20">
                Premium Imkoniyat
              </span>
            </div>
            <p className="text-xs text-zinc-500 mb-4">
              Kitob, darslik, yoki imtihon varaqasi matnini nusxalab ushbu joyga tashlang yoki telefoningizdan rasmga oling. AI avtomatik ravishda savol va javob variantlarini ajratib oladi!
            </p>

            <div className="mb-4">
               <label className="flex items-center justify-center w-full py-4 px-4 border-2 border-dashed border-zinc-300 rounded-xl hover:bg-zinc-50 cursor-pointer transition-colors group">
                 <input type="file" accept="image/*" onChange={handleOcrImageUpload} className="hidden" />
                 <div className="flex items-center gap-2 text-zinc-500 group-hover:text-zinc-700">
                    <Camera size={20} />
                    <span className="text-sm font-medium">Rasm yuklash yoki Kameraga olish</span>
                 </div>
               </label>
               {ocrImage && (
                 <div className="mt-3 relative rounded-xl overflow-hidden border border-zinc-200">
                   <img src={ocrImage} alt="Uploaded" className="w-full h-auto max-h-64 object-contain bg-zinc-50" />
                   <button onClick={() => setOcrImage(null)} className="absolute top-2 right-2 p-1.5 bg-black/50 text-white rounded-lg hover:bg-black/70 backdrop-blur-md">
                     <Trash2 size={16} />
                   </button>
                 </div>
               )}
            </div>

            <textarea
              rows={6}
              value={ocrText}
              onChange={e => setOcrText(e.target.value)}
              placeholder="Masalan: 1. O'zbekiston poytaxti qayer? A) Toshkent B) Samarqand C) Buxoro..."
              className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-xl text-sm placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:bg-white transition-all mb-4 font-sans"
            />
            <MagicButton
              onClick={handleGenerateOcr}
              disabled={generating || (!ocrText.trim() && !ocrImage)}
              label="Hujjatdan Savollarni Ajratib Olish"
              loading={generating}
              loadingLabel="Hujjat Tahlil Qilinmoqda..."
              icon={<Sparkles />}
            />
          </div>
        )}

        {/* Add Manual Button (only when in manual mode) */}
        {mode === 'manual' && (
          <div className="mb-8">
             <button
              onClick={addManualQuestion}
              className="w-full py-4 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-600 bg-white border-2 border-dashed border-zinc-300 rounded-xl hover:bg-zinc-50 hover:text-zinc-900 hover:border-zinc-400 transition-all shadow-sm"
            >
              <Plus size={16} />
              Qo'lda yangi savol qo'shish
            </button>
          </div>
        )}

        {/* Questions Editor */}
        {questions.length > 0 && (
          <div className="space-y-4 mb-8">
            <div className="flex items-center gap-2 mb-4 border-b border-zinc-200 pb-3">
              <FileText size={18} className="text-zinc-500" />
              <h2 className="text-base font-semibold text-zinc-900 tracking-tight">Umumiy Savollar ({questions.length})</h2>
            </div>
            
            {questions.map((q, qIndex) => (
              <div key={q._key || qIndex} className="bg-white p-5 rounded-xl border border-zinc-200 shadow-sm relative overflow-hidden group">
                {/* Visual marker */}
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-zinc-200 group-hover:bg-zinc-800 transition-colors"></div>
                
                <div className="flex gap-4 items-start mb-5 pl-2">
                  <span className="font-mono text-xs font-bold text-zinc-500 bg-zinc-100 px-2 py-1 rounded-md mt-1 border border-zinc-200">
                    Q{String(qIndex + 1).padStart(2, '0')}
                  </span>
                  {!q.correctOption && (
                    <span className="mt-1 shrink-0 px-2 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                      Javob belgilanmagan
                    </span>
                  )}
                  <div className="flex-1 min-w-0 bg-zinc-50 rounded-lg p-1 border border-transparent focus-within:border-zinc-300 transition-colors">
                    <MathInput
                      value={q.questionText}
                      onChange={(e: any) => {
                        const value = e.target.value;
                        updateQuestion(qIndex, q => ({ ...q, questionText: value }));
                      }}
                      placeholder="Savol matni..."
                      isTextarea={true}
                    />
                  </div>
                  <button
                    onClick={() => handleRegenerateQuestion(qIndex)}
                    disabled={regeneratingIndex !== null || generating}
                    className="p-2 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors mt-1 disabled:opacity-40 cursor-pointer"
                    title="AI bilan qayta yaratish (kunlik AI limitidan 1 ta sarflanadi)"
                  >
                    <RefreshCw size={16} className={regeneratingIndex === qIndex ? 'animate-spin' : ''} />
                  </button>
                  <button
                    onClick={() => setQuestions(prev => prev.filter((_, i) => i !== qIndex))}
                    className="p-2 text-zinc-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors mt-1"
                    title="O'chirish"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-12">
                  {q.options.map((opt: string, oIndex: number) => {
                    const isCorrect = q.correctOption === opt && opt !== '';
                    return (
                      <div key={oIndex} className={`flex items-start gap-3 p-2.5 rounded-lg border transition-all ${isCorrect ? 'border-emerald-500 bg-emerald-50/50 shadow-sm' : 'border-zinc-200 bg-white hover:border-zinc-300'}`}>
                        <div className="mt-1.5 flex items-center justify-center relative">
                          <input
                            type="radio"
                            name={`correct-${qIndex}`}
                            checked={isCorrect}
                            onChange={() => {
                              if (!opt.trim()) return toast.warning('Avval variantni yozing.');
                              updateQuestion(qIndex, q => ({ ...q, correctOption: opt }));
                            }}
                            className="w-4 h-4 text-emerald-700 border-zinc-300 focus:ring-emerald-500 cursor-pointer"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <MathInput
                            value={opt}
                            onChange={(e: any) => {
                              const newVal = e.target.value;
                              updateQuestion(qIndex, q => {
                                const oldVal = q.options[oIndex];
                                const options = q.options.map((o: string, i: number) => (i === oIndex ? newVal : o));
                                // To'g'ri javob shu variant bo'lsa — u ham birga yangilanadi
                                const correctOption = q.correctOption === oldVal && oldVal !== '' ? newVal : q.correctOption;
                                return { ...q, options, correctOption };
                              });
                            }}
                            placeholder={`Variant ${String.fromCharCode(65 + oIndex)}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

      </main>
    </div>
  );
}

// Senior-level UX: Click-to-edit Math Input
function MathInput({ 
  value, 
  onChange, 
  placeholder, 
  isTextarea = false 
}: { 
  value: string; 
  onChange: (e: any) => void; 
  placeholder: string; 
  isTextarea?: boolean; 
}) {
  const [isEditing, setIsEditing] = useState(false);

  if (!isEditing && value) {
    return (
      <div 
        onClick={() => setIsEditing(true)} 
        className={`cursor-text rounded-md px-3 py-2 transition-colors min-h-[36px] w-full flex items-center text-sm ${isTextarea ? 'items-start min-h-[50px]' : ''}`}
        title="Tahrirlash uchun bosing"
      >
        <FormattedText content={value} />
      </div>
    );
  }

  if (isTextarea) {
    return (
      <textarea
        value={value}
        onChange={onChange}
        onBlur={() => setIsEditing(false)}
        autoFocus={isEditing}
        rows={2}
        className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-md text-sm focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 resize-none shadow-sm"
        placeholder={placeholder}
      />
    );
  }

  return (
    <input
      type="text"
      value={value}
      onChange={onChange}
      onBlur={() => setIsEditing(false)}
      autoFocus={isEditing}
      className="w-full bg-white border border-zinc-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition-colors shadow-sm"
      placeholder={placeholder}
    />
  );
}
