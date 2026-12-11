import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Copy, ExternalLink, Check, Plus, SlidersHorizontal, Zap, ListOrdered } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../lib/db';
import { generateCustomTestQuestions, generateDiagnosticTest, generateMatrixTestQuestions } from '../lib/gemini';
import type { QuestionBlueprint } from '../lib/blueprint';
import { useNavigate } from 'react-router-dom';
import MagicButton from './MagicButton';
import { getAuthHeaders, getToken } from '../lib/auth';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

interface Props {
  initialGrade: string;
  blueprint: QuestionBlueprint[];
  onClose: () => void;
  teacherSubject?: string;
}

interface SubjectCount {
  subject: string;
  count: number;
  selected: boolean;
}

export default function AiTestCreatorModal({ initialGrade, blueprint, onClose, teacherSubject }: Props) {
  const navigate = useNavigate();
  const [activeMode, setActiveMode] = useState<'simple' | 'matrix'>('matrix');
  
  const [grade, setGrade] = useState(initialGrade);
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState('o\'zbek');
  
  // Simple Mode state
  const [simpleSubject, setSimpleSubject] = useState(teacherSubject || 'Barchasi (Diagnostika)');
  const [simpleQuestionCount, setSimpleQuestionCount] = useState<number>(15);
  const [simpleDifficulty, setSimpleDifficulty] = useState<string>('Aralash');

  // Matrix Mode state
  const [subjectCounts, setSubjectCounts] = useState<SubjectCount[]>([]);
  const [newCustomSubject, setNewCustomSubject] = useState('');
  const [showAddCustom, setShowAddCustom] = useState(false);
  
  // Difficulty breakdown in Matrix Mode
  const [difficultyBreakdown, setDifficultyBreakdown] = useState({
    oson: 10,
    orta: 15,
    qiyin: 5
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [createdTestId, setCreatedTestId] = useState<string | null>(null);

  useEffect(() => {
    db.getAllCategories().then(cats => {
      const defaults = ['Matematika', 'Informatika', 'Kimyo', 'Biologiya', 'Ingliz tili', 'Rus tili', 'Mantiq'];
      const allCats = Array.from(new Set([...defaults, ...cats]));
      
      const initialSubjectCounts: SubjectCount[] = allCats.map((cat, idx) => ({
        subject: cat,
        count: idx < 3 ? 10 : 5,
        selected: idx < 3
      }));
      
      setSubjectCounts(initialSubjectCounts);
    });
  }, []);

  const selectedSubjects = subjectCounts.filter(s => s.selected && s.count > 0);
  const totalSubjectQuestions = selectedSubjects.reduce((sum, s) => sum + s.count, 0);
  const totalDifficultyQuestions = difficultyBreakdown.oson + difficultyBreakdown.orta + difficultyBreakdown.qiyin;

  const syncDifficultyWithTotal = () => {
    const total = totalSubjectQuestions || 30;
    const oson = Math.round(total * 0.3);
    const qiyin = Math.round(total * 0.2);
    const orta = total - oson - qiyin;
    setDifficultyBreakdown({ oson, orta, qiyin });
  };

  const handleAddCustomSubject = async () => {
    if (!newCustomSubject.trim()) return;
    const subjectName = newCustomSubject.trim();
    await db.addCustomCategory(subjectName);
    
    if (!subjectCounts.some(s => s.subject.toLowerCase() === subjectName.toLowerCase())) {
      setSubjectCounts(prev => [...prev, { subject: subjectName, count: 10, selected: true }]);
    }
    setNewCustomSubject('');
    setShowAddCustom(false);
    toast.success(`"${subjectName}" fani qo'shildi!`);
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    const toastId = toast.loading('AI savollarni shakllantirmoqda... (30-45 soniya)');

    try {
      let questions: any[] = [];

      if (activeMode === 'simple') {
        if (simpleSubject === 'Barchasi (Diagnostika)' && simpleQuestionCount === 30) {
          const res = await generateDiagnosticTest(blueprint, grade, language);
          if (res) questions = res;
        } else {
          const actualSubject = simpleSubject === 'Barchasi (Diagnostika)' ? 'Matematika va Mantiq' : simpleSubject;
          const res = await generateCustomTestQuestions({
            subject: actualSubject,
            grade,
            questionCount: simpleQuestionCount,
            difficulty: simpleDifficulty,
            topic,
            language
          });
          if (res) {
            questions = res.map((q, idx) => {
              let resolvedCorrect = q.correctOption;
              if (typeof q.correctOption === 'string' && q.options && q.options.length > 0) {
                const letterMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
                const cNorm = String(q.correctOption).toLowerCase().replace(/[^a-z]/g, '');
                if (letterMap[cNorm] !== undefined && q.options[letterMap[cNorm]]) {
                  resolvedCorrect = q.options[letterMap[cNorm]];
                }
              }
              return {
                blueprintId: q.id || idx + 1,
                questionText: q.questionText,
                options: q.options,
                correctOption: resolvedCorrect,
                explanation: q.explanation,
                category: q.category || actualSubject,
                difficulty: q.difficulty || (simpleDifficulty === 'Aralash' ? 'O\'rta' : simpleDifficulty),
                skill: q.skill || 'Tushunish',
                thinkingType: 'Analitik'
              };
            });
          }
        }
      } else {
        if (selectedSubjects.length === 0) {
          toast.error('Kamida 1 ta fanni tanlang va savollar sonini kiriting!', { id: toastId });
          setIsGenerating(false);
          return;
        }

        const res = await generateMatrixTestQuestions({
          grade,
          subjects: selectedSubjects.map(s => ({ subject: s.subject, count: s.count })),
          difficulty: difficultyBreakdown,
          topic,
          language
        });

        if (res) {
          questions = res.map((q, idx) => {
            let resolvedCorrect = q.correctOption;
            if (typeof q.correctOption === 'string' && q.options && q.options.length > 0) {
              const letterMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
              const cNorm = String(q.correctOption).toLowerCase().replace(/[^a-z]/g, '');
              if (letterMap[cNorm] !== undefined && q.options[letterMap[cNorm]]) {
                resolvedCorrect = q.options[letterMap[cNorm]];
              }
            }
            return {
              blueprintId: q.id || idx + 1,
              questionText: q.questionText,
              options: q.options,
              correctOption: resolvedCorrect,
              explanation: q.explanation,
              category: q.category || selectedSubjects[0]?.subject || 'Matematika',
              difficulty: q.difficulty || 'O\'rta',
              skill: q.skill || 'Tushunish',
              thinkingType: 'Mantiqiy'
            };
          });
        }
      }

      if (!questions || questions.length === 0) {
        toast.error('AI savollarni yaratishda xatolik. Qayta urinib ko\'ring.', { id: toastId });
        return;
      }

      const testId = Math.floor(100000 + Math.random() * 900000).toString();
      
      const generatedBlueprint = questions.map((q, idx) => {
        const rawTopic = q.questionText
          ? q.questionText.replace(/<[^>]*>/g, '').trim()
          : (q.topic || `Savol #${idx + 1}`);
        return {
          id: q.blueprintId || q.id || idx + 1,
          topic: rawTopic.length > 75 ? rawTopic.substring(0, 75) + '...' : rawTopic,
          category: q.category || 'Matematika',
          skill: q.skill || 'Tushunish',
          thinkingType: q.thinkingType || 'Analitik',
          difficulty: q.difficulty || 'O\'rta',
          timeEstimate: '1min'
        };
      });

      await db.saveDiagnosticTest({
        id: testId,
        grade,
        blueprint: generatedBlueprint,
        questions,
        createdAt: new Date().toISOString(),
        status: 'active'
      });

      // Save to server database if teacher token exists
      if (getToken()) {
        try {
          const testTitle = topic.trim() ? `${grade}-sinf: ${topic.trim()}` : `${grade}-sinf AI Diagnostika Testi`;
          const testSubject = selectedSubjects.length > 0 ? selectedSubjects.map(s => s.subject).join(', ') : 'Diagnostika & Fanlar';

          const formattedQuestions = questions.map(q => ({
            ...q,
            questionText: q.questionText || '',
            options: Array.isArray(q.options) ? q.options : [],
            correctOption: typeof q.correctOption === 'number' ? q.correctOption : q.correctOption,
            explanation: q.explanation || ''
          }));

          await fetch(`${API_URL}/online-tests`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              id: testId,
              title: testTitle,
              subject: testSubject,
              grade,
              questions: formattedQuestions,
              isDiagnostic: true,
              durationMinutes: null,
              createdAt: new Date().toISOString()
            })
          });
        } catch (apiErr) {
          console.warn('Serverga saqlashda tarmoq ogohlantirish:', apiErr);
        }
      }

      setCreatedTestId(testId);
      toast.success(`Test muvaffaqiyatli yaratildi va saqlandi! Kod: ${testId}`, { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Xatolik yuz berdi: ' + err.message, { id: toastId });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 md:p-8">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          className="bg-[#fdfdfd] border border-black/10 w-full max-w-6xl rounded-none md:rounded-2xl overflow-hidden flex flex-col max-h-[90vh] shadow-[0_20px_60px_rgba(0,0,0,0.1)] selection:bg-black selection:text-white"
        >
          {/* Header & Main Tabs */}
          <div className={`flex flex-col bg-[#fdfdfd] ${createdTestId ? 'border-b border-black/10' : ''}`}>
            <div className="flex items-center justify-between p-6 md:p-10 pb-4">
              <div className="flex items-center gap-4 md:gap-6">
                <div className="w-10 h-10 md:w-12 md:h-12 border border-black/10 bg-[#111111] text-white flex items-center justify-center rounded-none">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-gray-500 block mb-1">AI KONSTRUKTOR</span>
                  <h2 className="text-xl md:text-3xl font-medium tracking-tight text-[#111111]">AI Test Yaratish</h2>
                </div>
              </div>
              <button 
                onClick={onClose} 
                className="p-2 md:p-3 text-gray-400 hover:text-black transition-colors border border-transparent hover:border-black/10 rounded-none focus:outline-none"
               aria-label="Yopish">
                <X className="w-6 h-6" strokeWidth={1.5} />
              </button>
            </div>


            {/* Mode Tabs (Integrated into header) */}
            {!createdTestId && (
              <div className="px-[15px] sm:px-6 md:px-10 bg-[#fdfdfd] border-b border-black/10 flex gap-6 md:gap-8 overflow-x-auto whitespace-nowrap scrollbar-none">
                <button
                  type="button"
                  onClick={() => setActiveMode('matrix')}
                  className={`pb-4 pt-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.2em] transition-all border-b-2 flex items-center gap-2 focus:outline-none -mb-[1px] ${
                    activeMode === 'matrix'
                      ? 'border-black text-[#111111]'
                      : 'border-transparent text-gray-400 hover:text-black'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Chuqur Sozlama</span>
                  <span className="hidden sm:inline">Chuqur Sozlama (Multi-Fan & Qiyinlik Matritsasi)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('simple')}
                  className={`pb-4 pt-2 text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.2em] transition-all border-b-2 flex items-center gap-2 focus:outline-none -mb-[1px] ${
                    activeMode === 'simple'
                      ? 'border-black text-[#111111]'
                      : 'border-transparent text-gray-400 hover:text-black'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" /> Tezkor Rejim
                </button>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-[15px] sm:p-6 md:p-8 overflow-y-auto space-y-6 md:space-y-8 flex-1">
            {createdTestId ? (
              <div className="text-center py-10 space-y-8">
                <div className="w-16 h-16 border border-black/10 bg-black text-white flex items-center justify-center mx-auto shadow-md">
                  <Check className="w-6 h-6" strokeWidth={2} />
                </div>
                <div>
                  <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-gray-500 block mb-2">MUVAFFAQIYATLI YARATILDI</span>
                  <h3 className="text-3xl font-medium tracking-tight text-[#111111]">Test Tayyor</h3>
                  <p className="text-xs text-gray-500 mt-2 leading-relaxed">O'quvchiga quyidagi 6 xonali test kodini taqdim eting</p>
                </div>

                <div className="p-8 bg-white border border-black/10 max-w-sm mx-auto flex items-center justify-between shadow-sm">
                  <div>
                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em]">TEST KODI</div>
                    <div className="text-4xl font-medium tracking-widest text-[#111111] mt-2 select-all font-mono">{createdTestId}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdTestId);
                      toast.success('Test kodi nusxalandi!');
                    }}
                    className="px-4 py-3 bg-black text-white border border-black text-[10px] font-bold uppercase tracking-[0.2em] hover:bg-black/80 transition-colors flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5" /> Nusxalash
                  </button>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row gap-3 justify-center items-center">
                  <MagicButton
                    type="button"
                    onClick={() => navigate('/online-tests')}
                    label="Online Testlarim Ro'yxati"
                    icon={<ListOrdered />}
                    variant="indigo"
                  />
                  <MagicButton
                    type="button"
                    onClick={() => navigate(`/online-tests/take/${createdTestId}`)}
                    label="Testni O'ynab ko'rish"
                    icon={<ExternalLink />}
                  />
                  <MagicButton
                    type="button"
                    onClick={() => setCreatedTestId(null)}
                    label="Yangi Test Yaratish"
                    variant="ghost"
                    icon={<Plus />}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-8">


                {activeMode === 'matrix' ? (
                  /* Matrix Mode */
                  <div className="space-y-8">
                    {/* Sinf Selector */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-4">Sinf Tanlang</label>
                  <div className="flex flex-wrap gap-2">
                    {['5', '6', '7', '8', '9', '10', '11'].map(g => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGrade(g)}
                        className={`px-5 py-2.5 text-xs font-bold transition-all border ${
                          grade === g
                            ? 'bg-black text-white border-black'
                            : 'bg-transparent text-gray-600 border-black/10 hover:border-black hover:text-black'
                        }`}
                      >
                        {g}-sinf
                      </button>
                    ))}
                  </div>
                </div>

                {/* Til Selector */}
                <div>
                  <label htmlFor="aitestcreatormodal-field-1" className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">Test Tili</label>
                  <select id="aitestcreatormodal-field-1"
                    value={language}
                    onChange={e => setLanguage(e.target.value)}
                    className="w-full bg-transparent border-b border-black/20 pb-3 text-base text-black focus:outline-none focus:border-black transition-colors"
                  >
                    <option value="o'zbek">O'zbek</option>
                    <option value="rus">Rus (Русский)</option>
                    <option value="ingliz">Ingliz (English)</option>
                    <option value="qozoq">Qozoq (Қазақ)</option>
                    <option value="tojik">Tojik (Тоҷикӣ)</option>
                  </select>
                </div>

                {/* Multi-subject selection */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-black/10 pb-3">
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em]">
                      Fanlarni Tanlang va Savollar Sonini Belgilang
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddCustom(!showAddCustom)}
                      className="text-[10px] font-bold text-black uppercase tracking-[0.2em] hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Yangi fan qo'shish
                    </button>
                  </div>

                  {showAddCustom && (
                    <div className="p-4 border border-black/10 bg-white flex gap-3">
                      <input
                        type="text"
                        value={newCustomSubject}
                        onChange={e => setNewCustomSubject(e.target.value)}
                        placeholder="Masalan: Fizika, Tarix, Geografiya..."
                        className="flex-1 bg-transparent border-b border-black/20 px-2 py-2 text-sm text-black focus:outline-none focus:border-black placeholder:text-gray-300"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomSubject}
                        className="px-5 py-2 bg-black text-white text-[10px] font-bold uppercase tracking-[0.2em] hover:bg-black/80"
                      >
                        Saqlash
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pr-1">
                    {subjectCounts.map((item, index) => (
                      <div
                        key={item.subject}
                        className={`p-4 border transition-all flex items-center justify-between gap-3 ${
                          item.selected
                            ? 'border-black bg-white shadow-sm'
                            : 'border-black/10 bg-transparent opacity-60 hover:opacity-100 hover:border-black/30'
                        }`}
                      >
                        <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={e => {
                              const checked = e.target.checked;
                              setSubjectCounts(prev =>
                                prev.map((s, i) => (i === index ? { ...s, selected: checked } : s))
                              );
                            }}
                            className="w-4 h-4 rounded-none border-black/20 text-black focus:ring-0"
                          />
                          <span className="text-sm font-medium text-black truncate">{item.subject}</span>
                        </label>

                        {item.selected && (
                          <div className="flex items-center gap-2 shrink-0">
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={item.count}
                              onChange={e => {
                                const val = Math.max(1, parseInt(e.target.value) || 1);
                                setSubjectCounts(prev =>
                                  prev.map((s, i) => (i === index ? { ...s, count: val } : s))
                                );
                              }}
                              className="w-14 text-center border-b border-black/30 bg-transparent py-1 text-xs font-mono font-bold text-black focus:outline-none focus:border-black"
                            />
                            <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">ta</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Subject Summary Badge */}
                  <div className="p-4 border border-black/10 bg-white flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.2em] flex items-center gap-2">
                      <span>TANLANGAN FANLAR:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedSubjects.map(s => (
                          <span key={s.subject} className="bg-black/5 border border-black/10 px-2.5 py-1 text-[10px] font-mono text-black">
                            {s.subject}: {s.count} ta
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-xs bg-black text-white px-3.5 py-1.5 uppercase tracking-widest">
                      Jami: {totalSubjectQuestions} ta savol
                    </div>
                  </div>
                </div>

                {/* Fine-grained Difficulty Distribution */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-black/10 pb-3">
                    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em]">
                      Qiyinchilik Darajalari Taqsimoti
                    </label>
                    <button
                      type="button"
                      onClick={syncDifficultyWithTotal}
                      className="text-[10px] font-bold text-gray-500 hover:text-black uppercase tracking-[0.2em] underline"
                    >
                      Fanlar jamiga moslash
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {/* Oson */}
                    <div className="p-4 border border-black/10 bg-white text-center space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">OSON</div>
                      <div className="flex items-center justify-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={difficultyBreakdown.oson}
                          onChange={e => setDifficultyBreakdown(prev => ({ ...prev, oson: Math.max(0, parseInt(e.target.value) || 0) }))}
                          className="w-16 text-center border-b border-black/30 bg-transparent py-1 text-xl font-mono font-bold text-black focus:outline-none focus:border-black"
                        />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">ta</span>
                      </div>
                    </div>

                    {/* O'rta */}
                    <div className="p-4 border border-black/10 bg-white text-center space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">O'RTACHA</div>
                      <div className="flex items-center justify-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={difficultyBreakdown.orta}
                          onChange={e => setDifficultyBreakdown(prev => ({ ...prev, orta: Math.max(0, parseInt(e.target.value) || 0) }))}
                          className="w-16 text-center border-b border-black/30 bg-transparent py-1 text-xl font-mono font-bold text-black focus:outline-none focus:border-black"
                        />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">ta</span>
                      </div>
                    </div>

                    {/* Qiyin */}
                    <div className="p-4 border border-black/10 bg-white text-center space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">QIYIN</div>
                      <div className="flex items-center justify-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={difficultyBreakdown.qiyin}
                          onChange={e => setDifficultyBreakdown(prev => ({ ...prev, qiyin: Math.max(0, parseInt(e.target.value) || 0) }))}
                          className="w-16 text-center border-b border-black/30 bg-transparent py-1 text-xl font-mono font-bold text-black focus:outline-none focus:border-black"
                        />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">ta</span>
                      </div>
                    </div>
                  </div>

                  {totalDifficultyQuestions !== totalSubjectQuestions && (
                    <div className="p-4 border border-black/20 bg-black/5 text-black text-xs flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-wider uppercase">
                        ⚠️ Fanlar jami (<strong>{totalSubjectQuestions}</strong>) va qiyinchiliklar jami (<strong>{totalDifficultyQuestions}</strong>) mos emas.
                      </span>
                      <button
                        type="button"
                        onClick={syncDifficultyWithTotal}
                        className="px-3 py-1 bg-black text-white font-bold text-[9px] uppercase tracking-[0.2em]"
                      >
                        Tenglashtirish
                      </button>
                    </div>
                  )}
                </div>

                {/* Mavzu Yo'nalishi */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">
                    Maxsus Mavzu Yo'nalishi <span className="text-gray-300 font-normal lowercase">(ixtiyoriy)</span>
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    placeholder="Masalan: Tenglamalar, Kasrlar, Shakllar mantiqi..."
                    className="w-full bg-transparent border-b border-black/20 pb-3 text-sm text-black placeholder:text-gray-300 focus:outline-none focus:border-black transition-colors"
                  />
                </div>
              </div>
            ) : (
              /* Simple Mode */
              <div className="space-y-8">
                {/* Fan / Subject */}
                <div>
                  <label htmlFor="aitestcreatormodal-field-2" className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">Fan / Kategoriya</label>
                  <select id="aitestcreatormodal-field-2"
                    value={simpleSubject}
                    onChange={e => setSimpleSubject(e.target.value)}
                    className="w-full bg-transparent border-b border-black/20 pb-3 text-base text-black focus:outline-none focus:border-black transition-colors"
                  >
                    <option value="Barchasi (Diagnostika)">Barchasi (Diagnostika)</option>
                    {subjectCounts.map(item => (
                      <option key={item.subject} value={item.subject}>{item.subject}</option>
                    ))}
                  </select>
                </div>

                {/* Sinf, Til & Savollar Soni Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
                  <div>
                    <label htmlFor="aitestcreatormodal-field-3" className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">Sinf</label>
                    <select id="aitestcreatormodal-field-3"
                      value={grade}
                      onChange={e => setGrade(e.target.value)}
                      className="w-full bg-transparent border-b border-black/20 pb-3 text-base text-black focus:outline-none focus:border-black transition-colors"
                    >
                      {['5', '6', '7', '8', '9', '10', '11'].map(g => (
                        <option key={g} value={g}>{g}-sinf</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="aitestcreatormodal-field-4" className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">Til</label>
                    <select id="aitestcreatormodal-field-4"
                      value={language}
                      onChange={e => setLanguage(e.target.value)}
                      className="w-full bg-transparent border-b border-black/20 pb-3 text-base text-black focus:outline-none focus:border-black transition-colors"
                    >
                      <option value="o'zbek">O'zbek</option>
                      <option value="rus">Rus</option>
                      <option value="ingliz">Ingliz</option>
                      <option value="qozoq">Qozoq</option>
                      <option value="tojik">Tojik</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="aitestcreatormodal-field-5" className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">Savollar soni</label>
                    <select id="aitestcreatormodal-field-5"
                      value={simpleQuestionCount}
                      onChange={e => setSimpleQuestionCount(Number(e.target.value))}
                      className="w-full bg-transparent border-b border-black/20 pb-3 text-base text-black focus:outline-none focus:border-black transition-colors"
                    >
                      <option value={5}>5 ta savol (Qisqa test)</option>
                      <option value={10}>10 ta savol</option>
                      <option value={15}>15 ta savol (Standart)</option>
                      <option value={20}>20 ta savol</option>
                      <option value={30}>30 ta savol (To'liq Diagnostika)</option>
                    </select>
                  </div>
                </div>

                {/* Qiyinlik darajasi */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-4">Qiyinlik Darajasi</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['Aralash', 'Oson', "O'rta", 'Qiyin'].map(d => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSimpleDifficulty(d)}
                        className={`py-3 text-xs font-bold transition-all border ${
                          simpleDifficulty === d
                            ? 'bg-black text-white border-black'
                            : 'bg-transparent text-gray-500 border-black/10 hover:border-black hover:text-black'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kontekst / Mavzu (Optional) */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-[0.3em] mb-2">
                    Mavzu yoki Maxsus Yo'nalish <span className="text-gray-300 font-normal lowercase">(ixtiyoriy)</span>
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    placeholder="Masalan: Tenglamalar, Kasrlar, Shakllar mantiqi..."
                    className="w-full bg-transparent border-b border-black/20 pb-3 text-sm text-black placeholder:text-gray-300 focus:outline-none focus:border-black transition-colors"
                  />
                </div>
              </div>
            )}
            </div>
            )}
          </div>

          {/* Footer */}
          {!createdTestId && (
            <div className="p-[15px] sm:p-6 border-t border-black/10 bg-white flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
              <div className="text-[10px] font-bold text-gray-500 uppercase tracking-[0.2em] text-center sm:text-left">
                {activeMode === 'matrix' ? (
                  <span>Jami: <strong className="text-black font-mono">{totalSubjectQuestions} ta</strong> savol</span>
                ) : (
                  <span>Jami: <strong className="text-black font-mono">{simpleQuestionCount} ta</strong> savol</span>
                )}
              </div>
              <div className="flex gap-2 sm:gap-4 items-center">
                <MagicButton
                  type="button"
                  onClick={onClose}
                  label="Bekor qilish"
                  variant="ghost"
                />
                <MagicButton
                  type="button"
                  disabled={isGenerating}
                  onClick={handleGenerate}
                  label="AI Testni Yaratish"
                  loading={isGenerating}
                  loadingLabel="Yaratilmoqda..."
                  icon={<Sparkles />}
                />
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
