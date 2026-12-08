/**
 * Matnni ovozli o'qish (Web Speech API) — pullik xizmatlarsiz, barcha zamonaviy brauzerlarda.
 *
 * Sifat uchun:
 *  • ovozlar ro'yxati yuklanishini kutadi (Chrome uni kechikib beradi — avval birinchi bosishda
 *    standart, ko'pincha noto'g'ri tildagi ovoz tanlanardi);
 *  • tilga mos eng sifatli ovozni tanlaydi (Natural / Neural / Google / Premium / Enhanced);
 *  • o'zbekcha matn: o'zbek ovozi bo'lmasa — turk ovozi (lotin yozuvidagi o'zbek matnini rus
 *    ovozidan ancha to'g'ri o'qiydi), keyin rus;
 *  • uzun matnni gaplarga bo'lib o'qiydi — Chrome ~15 soniyadan keyin uzun gapni kesib qo'yadi.
 */

// LaTeX va Markdown belgilarini o'qishga qulay matnga aylantirish
function cleanTextForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\$\$(.*?)\$\$/gs, '$1')
    .replace(/\$(.*?)\$/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 taqsim $2')
    .replace(/\\sqrt\{([^}]+)\}/g, 'ildiz ostida $1')
    .replace(/\^2/g, ' kvadrat')
    .replace(/\^3/g, ' kub')
    .replace(/\\cdot/g, ' ko\'paytirilgan ')
    .replace(/\\times/g, ' ko\'paytirilgan ')
    .replace(/\\div/g, ' bo\'lingan ')
    .replace(/\\pm/g, ' musbat yoki manfiy ')
    .replace(/<[^>]*>/g, '')
    .replace(/[*_#`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Gaplarga bo'lish (har bo'lak ≤ 180 belgi) */
export function splitForSpeech(text: string, max = 180): string[] {
  const sentences = text.match(/[^.!?;:]+[.!?;:]*/g) || [text];
  const chunks: string[] = [];
  let cur = '';
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if ((cur + ' ' + sentence).trim().length <= max) {
      cur = (cur + ' ' + sentence).trim();
      continue;
    }
    if (cur) chunks.push(cur);
    if (sentence.length <= max) { cur = sentence; continue; }
    // Juda uzun gap — vergul/bo'sh joy bo'yicha bo'lamiz
    cur = '';
    for (const word of sentence.split(/(?<=,)\s+|\s+/)) {
      if ((cur + ' ' + word).trim().length > max && cur) { chunks.push(cur); cur = word; } else cur = (cur + ' ' + word).trim();
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

const QUALITY_HINTS = /natural|neural|online|google|premium|enhanced|siri|wavenet/i;

/** Tilga mos eng yaxshi ovozni tanlaydi (sinovdan o'tkazish uchun eksport qilingan) */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  const want = lang.toLowerCase();
  const base = want.split('-')[0];
  // O'zbekcha uchun zaxira tillar: turk (lotin yozuvi o'xshash), keyin rus
  const chain = base === 'uz' ? ['uz', 'tr', 'ru'] : [base];
  for (const code of chain) {
    const candidates = voices.filter(v => v.lang.toLowerCase().replace('_', '-').startsWith(code));
    if (!candidates.length) continue;
    const score = (v: SpeechSynthesisVoice) =>
      (v.lang.toLowerCase().replace('_', '-') === want ? 4 : 0) + // aniq mintaqa (en-US)
      (QUALITY_HINTS.test(v.name) ? 3 : 0) +
      (v.localService ? 1 : 0);
    return [...candidates].sort((a, b) => score(b) - score(a))[0];
  }
  return null;
}

let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!('speechSynthesis' in window)) return Promise.resolve([]);
  const now = window.speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  voicesPromise ||= new Promise(resolve => {
    const done = () => resolve(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1200); // ba'zi brauzerlar hodisani yubormaydi
  });
  return voicesPromise;
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) void loadVoices();

let session = 0;
let speaking = false;

export const tts = {
  speak: (
    text: string,
    options?: {
      lang?: string;
      rate?: number;
      pitch?: number;
      onEnd?: () => void;
      onError?: () => void;
    },
  ) => {
    if (!('speechSynthesis' in window)) {
      console.warn('SpeechSynthesis API brauzerda mavjud emas');
      options?.onError?.();
      return;
    }
    window.speechSynthesis.cancel();
    const id = ++session;
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) { options?.onEnd?.(); return; }

    const lang = options?.lang || 'uz-UZ';
    speaking = true;
    void loadVoices().then(voices => {
      if (id !== session) return; // shu orada boshqa matn boshlangan yoki to'xtatilgan
      const voice = pickVoice(voices, lang);
      const chunks = splitForSpeech(cleaned);

      const speakChunk = (i: number) => {
        if (id !== session) return;
        if (i >= chunks.length) { speaking = false; options?.onEnd?.(); return; }
        const u = new SpeechSynthesisUtterance(chunks[i]);
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = lang;
        u.rate = options?.rate ?? 0.95;
        u.pitch = options?.pitch ?? 1;
        u.onend = () => speakChunk(i + 1);
        u.onerror = e => {
          if (id !== session) return;
          // 'interrupted'/'canceled' — foydalanuvchi to'xtatgan, xato emas
          if (e.error === 'interrupted' || e.error === 'canceled') return;
          speaking = false;
          options?.onError?.();
        };
        window.speechSynthesis.speak(u);
      };
      speakChunk(0);
    });
  },

  stop: () => {
    session++;
    speaking = false;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  },

  isSpeaking: () => speaking && 'speechSynthesis' in window && window.speechSynthesis.speaking,
};
