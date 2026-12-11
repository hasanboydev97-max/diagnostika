import { useState } from 'react';
import { X, Send, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getSavedChatId,
  saveChatId,
  sendTelegramMessage,
  escapeTelegramHtml,
  splitTelegramMessage,
} from '../lib/telegram';

interface ResultRow {
  studentName: string;
  score: number;
  totalScore: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  testTitle: string;
  results: ResultRow[];
}

/** Butun sinf natijalarini bitta tugma bilan ota-onalar Telegram guruhiga yuborish */
export default function ClassResultsTelegramModal({ open, onClose, testTitle, results }: Props) {
  const [chatId, setChatId] = useState(getSavedChatId());
  const [showNames, setShowNames] = useState(true);
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const pct = (r: ResultRow) => (r.totalScore > 0 ? Math.round((r.score / r.totalScore) * 100) : 0);
  const sorted = [...results].sort((a, b) => pct(b) - pct(a));
  const avg = sorted.length ? Math.round(sorted.reduce((s, r) => s + pct(r), 0) / sorted.length) : 0;

  const buildMessage = () => {
    const medal = (i: number) => (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`);
    let msg = `📊 <b>${escapeTelegramHtml(testTitle)}</b> — natijalar\n\n`;
    msg += `👥 Qatnashdi: <b>${sorted.length}</b> nafar\n`;
    msg += `📈 O'rtacha natija: <b>${avg}%</b>\n\n`;
    if (showNames) {
      sorted.forEach((r, i) => {
        msg += `${medal(i)} ${escapeTelegramHtml(r.studentName)} — ${r.score}/${r.totalScore} (${pct(r)}%)\n`;
      });
    } else {
      const bands = [
        { label: "90–100% (a'lo)", n: sorted.filter(r => pct(r) >= 90).length },
        { label: '70–89% (yaxshi)', n: sorted.filter(r => pct(r) >= 70 && pct(r) < 90).length },
        { label: '50–69% (qoniqarli)', n: sorted.filter(r => pct(r) >= 50 && pct(r) < 70).length },
        { label: '0–49% (past)', n: sorted.filter(r => pct(r) < 50).length },
      ];
      bands.forEach(b => { msg += `• ${b.label}: ${b.n} nafar\n`; });
    }
    return msg;
  };

  const send = async () => {
    if (!chatId.trim()) {
      toast.error('Guruh yoki chat ID sini kiriting');
      return;
    }
    setSending(true);
    saveChatId(chatId);
    try {
      for (const part of splitTelegramMessage(buildMessage())) {
        const r = await sendTelegramMessage(chatId, part);
        if (!r.success) throw new Error(r.message);
      }
      toast.success('Natijalar Telegramga yuborildi');
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Yuborishda xatolik');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl p-6 md:p-8 w-full max-w-md shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full hover:bg-neutral-100 cursor-pointer" aria-label="Yopish">
          <X size={18} />
        </button>
        <h3 className="text-lg font-semibold text-neutral-900 mb-1">Sinf natijalarini Telegramga yuborish</h3>
        <p className="text-xs text-neutral-500 mb-5 leading-relaxed">
          Botni ota-onalar guruhiga qo'shing va guruh ID sini kiriting (odatda <code>-100</code> bilan boshlanadi).
        </p>

        <label htmlFor="classresultstelegrammodal-field-1" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Chat / guruh ID</label>
        <input id="classresultstelegrammodal-field-1"
          value={chatId}
          onChange={e => setChatId(e.target.value)}
          placeholder="-1001234567890"
          className="w-full mt-1 mb-4 px-4 py-3 rounded-xl border border-black/10 font-mono text-sm focus:outline-none focus:border-black"
        />

        <label className="flex items-center gap-2 text-sm text-neutral-700 mb-5 cursor-pointer">
          <input type="checkbox" checked={showNames} onChange={e => setShowNames(e.target.checked)} />
          O'quvchilar ismi bilan reyting ko'rsatilsin
        </label>

        <pre className="text-[11px] bg-neutral-50 border border-black/5 rounded-xl p-3 max-h-48 overflow-auto whitespace-pre-wrap mb-5 font-sans">
          {buildMessage().replace(/<\/?b>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')}
        </pre>

        <button
          onClick={send}
          disabled={sending || sorted.length === 0}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Yuborish
        </button>
      </div>
    </div>
  );
}
