import { GoogleGenerativeAI } from '@google/generative-ai';
import { executeResilientTextGen, executeResilientVisionOCR } from '../services/aiOrchestrator.js';

// Vision uchun: pullik yoki bepul Gemini kaliti yetarli (dinamik tekshiruv)
const checkHasGeminiKey = () => !!(
  process.env.GEMINI_PAID_API_KEY ||
  process.env.VITE_GEMINI_PAID_API_KEY ||
  process.env.GEMINI_API_KEY ||
  process.env.VITE_GEMINI_API_KEY
);


export const generateText = async (req, res) => {
  try {
    // Xavfsizlik: systemPrompt va isPremium mijozdan qabul qilinmaydi — aks holda
    // ochiq endpoint orqali pullik modelni va istalgan system prompt'ni ishlatish mumkin edi.
    const { prompt } = req.body;
    if (!prompt || typeof prompt !== 'string') return res.status(400).json({ error: 'Prompt is required' });

    if (prompt.length > 50000) {
      return res.status(400).json({ error: 'Prompt juda uzun (max 50000 belgi).' });
    }

    const defaultSystemPrompt = 'You are an educational assistant for teachers. Always respond with valid JSON only, no markdown, no extra text.';

    const result = await executeResilientTextGen({
      prompt,
      systemPrompt: defaultSystemPrompt,
      isPremium: false
    });

    if (!result.success) {
      return res.status(503).json({ error: result.error || 'AI xizmati vaqtincha mavjud emas.' });
    }

    return res.json({ text: result.text });
  } catch (error) {
    console.error('[generateText] Xato:', error.message);
    res.status(500).json({ error: error.message });
  }
};


// ─── Diagnostika xulosasi (ochiq, o'quvchilar uchun) ──────────────────────────
// Klient erkin prompt yubormaydi — faqat tuzilgan, zod bilan tekshirilgan ma'lumot.
// Prompt serverda quriladi, shuning uchun endpoint'ni "bepul AI proxy" sifatida ishlatib bo'lmaydi.

/** Foydalanuvchi matnini promptga xavfsiz qo'shish: qator ko'chirish va qo'shtirnoqlarni olib tashlash. */
const clean = (value, max = 150) => String(value ?? '').replace(/[\r\n`"\\]+/g, ' ').trim().slice(0, max);

export function buildDiagnosticSummaryPrompt({ studentName, grade, scores, skills, failedTopics, failedDifficulties }) {
  const scoresText = Object.entries(scores).map(([cat, v]) => `- ${clean(cat, 100)}: ${Math.round(v)}%`).join('\n');
  const skillsText = Object.entries(skills).map(([sk, v]) => `- ${clean(sk, 100)}: ${Math.round(v)}%`).join('\n');
  const topics = [...new Set(failedTopics.map(t => clean(t)))].filter(Boolean).join(', ');
  const difficulties = [...new Set(failedDifficulties.map(d => clean(d, 30)))].filter(Boolean).join(', ');

  return `Siz malakali o'qituvchi va psixologsiz. Quyidagi o'quvchining maktab kirish imtihonidagi test natijalarini tahlil qiling va 2 qismdan iborat xulosa yozing.
O'quvchi ismi: ${clean(studentName, 120)}
O'quvchi sinfi: ${clean(grade, 16)}-sinf

Umumiy natijalar (Fanlar bo'yicha):
${scoresText || "- Ma'lumot yo'q"}

Kognitiv ko'nikmalar tahlili (Qaysi fikrlash turi qanday rivojlangan):
${skillsText || "- Ma'lumot yo'q"}

O'quvchi xato qilgan spesifik joylar:
- Xato qilingan aniq mavzular: ${topics || "Deyarli yo'q, juda yaxshi"}
- Qaysi qiyinlikdagi savollarda ko'p xato qildi: ${difficulties || 'Hech qaysi'}

Vazifa:
Iltimos, javobni faqat va faqat quyidagi JSON formatida qaytaring, boshqa hech qanday izoh qo'shmang. Tahlilda o'quvchining KOGNITIV KO'NIKMALARIGA (masalan, "Yodlash zo'r, lekin tahlil qilish yo'q") alohida chuqur urg'u bering. Matn ichida hech qachon qochirilmagan qo'shtirnoq (") ishlatmang, uning o'rniga yakkalik qo'shtirnoq (') ishlating:
{
  "summary": "O'quvchining kuchli va zaif tomonlari (qaysi mavzular va ko'nikmalarda oqsagani), umumiy intellektual profili haqida 3-4 gapdan iborat chuqur tahlil (o'zbek tilida).",
  "advice": "O'quvchi o'zini qanday rivojlantirishi kerakligi, xato qilgan mavzularini qanday to'g'rilashi haqida amaliy, motivatsion 3-4 gapdan iborat maslahat (o'zbek tilida).",
  "roadmap": [
    {
      "time": "1-bosqich (1-2 oy)",
      "goal": "Qisqa va lo'nda sarlavha (maksimal 3-5 so'z, masalan: Bazaviy bo'shliqlarni yopish)",
      "exercises": ["Aniq 1-amaliyot (masalan: kunlik 5ta algebra mashqi)", "Aniq 2-amaliyot (masalan: mantiqiy testlar)"],
      "outcome": "Kutilayotgan natija (masalan: 70% barqaror natija)"
    },
    {
      "time": "2-bosqich (3-4 oy)",
      "goal": "Qisqa sarlavha (masalan: Mantiq va tahlilni kuchaytirish)",
      "exercises": ["Amaliyot 1", "Amaliyot 2"],
      "outcome": "Kutilayotgan natija (masalan: 85% ga yetkazish)"
    },
    {
      "time": "3-bosqich (5-6 oy)",
      "goal": "Qisqa sarlavha (masalan: Murakkab masalalar va olimpiada)",
      "exercises": ["Amaliyot 1", "Amaliyot 2"],
      "outcome": "Kutilayotgan yakuniy natija (masalan: 95% ga erishish)"
    }
  ]
}`;
}

export const generateDiagnosticSummary = async (req, res) => {
  try {
    const result = await executeResilientTextGen({
      prompt: buildDiagnosticSummaryPrompt(req.body),
      systemPrompt: 'You are an educational assistant for teachers. Always respond with valid JSON only, no markdown, no extra text.',
      isPremium: false,
    });
    if (!result.success) {
      return res.status(503).json({ error: result.error || 'AI xizmati vaqtincha mavjud emas.' });
    }
    return res.json({ text: result.text });
  } catch (error) {
    console.error('[generateDiagnosticSummary] Xato:', error.message);
    res.status(500).json({ error: 'AI xulosasini yaratishda xatolik' });
  }
};


export const generateVision = async (req, res) => {
  try {
    const { prompt, images, requireJson } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
    // BUG #2 FIX: pullik yoki bepul kalit bormi tekshir (dinamik)
    if (!checkHasGeminiKey()) {
      return res.status(503).json({ error: 'Gemini API kaliti sozlanmagan. Admin bilan bog\'laning.' });
    }

    if (prompt.length > 50000) {
      return res.status(400).json({ error: 'Prompt juda uzun (max 50000 belgi).' });
    }

    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'Kamida bitta rasm talab qilinadi.' });
    }

    // Orchestrator orqali xavfsiz chaqirish (Rate limit, fallback va concurrency queue bilan ishlaydi)
    const result = await executeResilientVisionOCR({
      promptText: prompt,
      imageBase64: images[0].data,
      imageMimeType: images[0].mimeType || 'image/jpeg'
    });

    if (result.success && result.rawData) {
      // requireJson logic is handled inside orchestrator
      return res.json({ text: JSON.stringify(result.rawData) });
    }

    res.status(503).json({ error: result.error || "Rasm formatini tahlil qilib bo'lmadi." });
  } catch (error) {
    console.error('[generateVision] Xato:', error.message);
    res.status(500).json({ error: error.message });
  }
};

export const explainMistake = async (req, res) => {
  try {
    const { questionText, options, studentAnswer, correctAnswer, subject, grade } = req.body;
    if (!questionText) {
      return res.status(400).json({ error: 'Savol matni kiritilishi shart.' });
    }

    const prompt = `
Savol: "${clean(questionText, 4000)}"
Variantlar: ${JSON.stringify((options || []).map(o => clean(o, 1000)))}
O'quvchining belgilagan javobi: "${clean(studentAnswer, 1000) || 'Belgilanmagan'}"
To'g'ri javob: "${clean(correctAnswer, 1000)}"
Fan: ${clean(subject, 100) || 'Umumiy'}
Sinf: ${clean(grade, 16) || '5'}-sinf

Quyidagi 3 qismdan iborat tushuntirish ber:
1. 💡 **Xatoning ehtimoliy sababi** (o'quvchi nima uchun chalg'igan bo'lishi mumkin)
2. 📝 **Qadamma-qadam to'g'ri yechim** (formula yoki mantiqiy asos bilan)
3. 🎯 **Eslab qolish uchun maslahat** (o'quvchi kelgusida bu xatoni takrorlamasligi uchun)

Javobni o'quvchiga dalda beruvchi do'stona tilda, tushunarli formatda o'zbek tilida yoz.
`;

    const systemPrompt = 'Sen o\'quvchilarga xatolarini mehribonlik bilan tushuntiruvchi professional pedagogik AI mentorsan. O\'zbek tilida ravon va tushunarli yoz. Kerakli formulalarni $...$ ichida LaTeX formatida ko\'rsat.';

    const result = await executeResilientTextGen({
      prompt,
      systemPrompt,
      isPremium: false
    });

    if (!result.success) {
      return res.status(503).json({ error: result.error || 'AI xizmati vaqtincha mavjud emas.' });
    }

    res.json({ explanation: result.text });
  } catch (error) {
    console.error('[explainMistake] Xato:', error.message);
    res.status(500).json({ error: error.message });
  }
};
