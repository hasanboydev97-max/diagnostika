/**
 * Javoblar kaliti bilan ishlash: o'quvchiga yuboriladigan testdan to'g'ri javoblarni
 * olib tashlash va javoblarni faqat serverda baholash.
 */
import { isAnswerCorrect } from './scoring.js';

/** O'quvchiga hech qachon yuborilmasligi kerak bo'lgan savol maydonlari */
export const ANSWER_FIELDS = [
  'correctOption',
  'correctAnswerIndex',
  'correctAnswerText',
  'correctAnswer',
  'answer',
  'explanation',
  'solution',
];

const LETTERS = { a: 0, b: 1, c: 2, d: 3, e: 4 };

function stripHtml(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Bitta savoldan javob maydonlarini olib tashlaydi (asl obyektni o'zgartirmaydi) */
export function stripQuestionAnswers(question) {
  if (!question || typeof question !== 'object') return question;
  const copy = { ...question };
  for (const key of ANSWER_FIELDS) delete copy[key];
  return copy;
}

/** Testning o'quvchiga ko'rsatiladigan nusxasi — to'g'ri javoblarsiz */
export function stripTestAnswers(test) {
  if (!test) return test;
  return {
    ...test,
    questions: Array.isArray(test.questions) ? test.questions.map(stripQuestionAnswers) : test.questions,
  };
}

/** To'g'ri javobning matnini aniqlaydi (correctOption harf, indeks yoki matn bo'lishi mumkin) */
export function resolveCorrectText(question) {
  if (!question) return '';
  const options = Array.isArray(question.options) ? question.options : [];
  const co = question.correctOption;

  if (typeof co === 'number' && options[co] !== undefined) return options[co];
  if (typeof co === 'string' && co.trim()) {
    const letter = co.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (co.trim().length <= 2 && LETTERS[letter] !== undefined && options[LETTERS[letter]] !== undefined) {
      return options[LETTERS[letter]];
    }
    return co;
  }
  if (Number.isInteger(question.correctAnswerIndex) && options[question.correctAnswerIndex] !== undefined) {
    return options[question.correctAnswerIndex];
  }
  return question.correctAnswerText || '';
}

/** Bitta javobni asl savolga nisbatan tekshiradi */
export function isQuestionAnsweredCorrectly(question, answer) {
  if (!question) return false;
  const options = question.options || [];
  const co = question.correctOption;
  if (typeof co === 'string' && co.trim() && isAnswerCorrect(answer, co, options)) return true;
  const text = resolveCorrectText(question);
  return text ? isAnswerCorrect(answer, String(text), options) : false;
}

/**
 * O'quvchi javoblarini serverdagi asl test bo'yicha baholaydi.
 *
 * O'quvchi savollarni (va variantlarni) aralashtirilgan tartibda ko'radi, shuning uchun
 * mijoz yuborgan savollar asl savollarga matni bo'yicha moslanadi. Javoblar
 * mijoz tartibidagi indeks bo'yicha keladi: answers[i] — i-savolga javob.
 *
 * @returns {{ score: number, totalScore: number, correctness: boolean[], questions: object[] }}
 *   correctness va questions mijoz tartibida; questions — to'g'ri javob qo'shilgan snapshot.
 */
export function gradeSubmission(testQuestions, clientQuestions, answers) {
  const original = Array.isArray(testQuestions) ? testQuestions : [];
  const ans = answers && typeof answers === 'object' ? answers : {};
  const totalScore = original.length;

  // Mijoz savollari bo'lmasa — asl tartib bo'yicha baholaymiz
  const useClientOrder = Array.isArray(clientQuestions) && clientQuestions.length > 0;

  const byText = new Map();
  for (const q of original) {
    const key = stripHtml(q?.questionText);
    if (!byText.has(key)) byText.set(key, []);
    byText.get(key).push(q);
  }

  const order = useClientOrder ? clientQuestions : original;
  const correctness = [];
  const questions = [];
  let score = 0;

  order.forEach((clientQ, i) => {
    const originalQ = useClientOrder ? byText.get(stripHtml(clientQ?.questionText))?.shift() : clientQ;
    if (!originalQ) {
      // Testda yo'q savol — hisobga olinmaydi va snapshotga kiritilmaydi
      correctness.push(false);
      questions.push(null);
      return;
    }

    const ok = isQuestionAnsweredCorrectly(originalQ, ans[i]);
    if (ok) score += 1;
    correctness.push(ok);

    // O'quvchi ko'rgan variantlar tartibini saqlaymiz, agar ular asl variantlar bilan bir xil bo'lsa
    const origOptions = Array.isArray(originalQ.options) ? originalQ.options : [];
    const clientOptions = Array.isArray(clientQ?.options) ? clientQ.options : null;
    const sameSet =
      clientOptions &&
      clientOptions.length === origOptions.length &&
      clientOptions.every(o => origOptions.includes(o));

    const correctText = resolveCorrectText(originalQ);
    questions.push({
      ...originalQ,
      options: sameSet ? clientOptions : origOptions,
      correctOption: correctText,
      correctAnswerText: correctText,
    });
  });

  return {
    score,
    totalScore,
    correctness,
    questions: questions.map(q => q || { questionText: '', options: [] }),
  };
}
