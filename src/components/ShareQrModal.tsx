import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Download, Maximize2, Minimize2 } from 'lucide-react';
import { toast } from 'sonner';

interface ShareQrModalProps {
  open: boolean;
  onClose: () => void;
  url: string;
  title: string;
}

/**
 * Testga kirish havolasini QR kod ko'rinishida ko'rsatadi.
 * "Proyektor rejimi" — QR butun ekranga kattalashadi, o'quvchilar telefon bilan skanerlaydi.
 */
export default function ShareQrModal({ open, onClose, url, title }: ShareQrModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(url, { width: 1024, margin: 1, errorCorrectionLevel: 'M' })
      .then(setDataUrl)
      .catch(() => toast.error("QR kod yaratib bo'lmadi"));
  }, [open, url]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fullscreen) setFullscreen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, fullscreen, onClose]);

  if (!open) return null;

  const copy = () => {
    navigator.clipboard.writeText(url);
    toast.success('Havola nusxalandi');
  };

  const download = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${title.replace(/[^\p{L}\p{N}]+/gu, '_') || 'test'}_QR.png`;
    a.click();
  };

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center p-6 gap-6">
        <h2 className="text-3xl md:text-5xl font-semibold tracking-tight text-center text-neutral-900">{title}</h2>
        {dataUrl && <img src={dataUrl} alt="Test QR kodi" className="w-[min(70vh,80vw)] h-[min(70vh,80vw)]" />}
        <p className="text-lg md:text-2xl text-neutral-500 font-mono break-all text-center">{url}</p>
        <button
          onClick={() => setFullscreen(false)}
          className="absolute top-6 right-6 p-3 rounded-full bg-neutral-100 hover:bg-neutral-200 cursor-pointer"
          aria-label="Kichraytirish"
        >
          <Minimize2 size={22} />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl p-6 md:p-8 w-full max-w-sm shadow-2xl relative" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full hover:bg-neutral-100 cursor-pointer" aria-label="Yopish">
          <X size={18} />
        </button>
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400 mb-1">QR kod orqali kirish</p>
        <h3 className="text-lg font-semibold text-neutral-900 mb-5 pr-8">{title}</h3>

        <div className="aspect-square w-full bg-neutral-50 rounded-2xl flex items-center justify-center border border-black/5 mb-4">
          {dataUrl ? <img src={dataUrl} alt="Test QR kodi" className="w-full h-full p-3" /> : <span className="text-xs text-neutral-400">Yuklanmoqda...</span>}
        </div>

        <p className="text-xs text-neutral-500 font-mono break-all mb-5">{url}</p>

        <div className="grid grid-cols-3 gap-2">
          <button onClick={() => setFullscreen(true)} className="flex flex-col items-center gap-1 p-3 rounded-2xl bg-neutral-900 text-white text-[11px] font-semibold cursor-pointer hover:bg-black">
            <Maximize2 size={16} /> Proyektor
          </button>
          <button onClick={copy} className="flex flex-col items-center gap-1 p-3 rounded-2xl border border-black/10 text-[11px] font-semibold cursor-pointer hover:bg-neutral-50">
            <Copy size={16} /> Nusxalash
          </button>
          <button onClick={download} className="flex flex-col items-center gap-1 p-3 rounded-2xl border border-black/10 text-[11px] font-semibold cursor-pointer hover:bg-neutral-50">
            <Download size={16} /> PNG
          </button>
        </div>
      </div>
    </div>
  );
}
