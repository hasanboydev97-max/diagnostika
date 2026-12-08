/**
 * Unit Tests — javoblar kalitini yashirish va serverda baholash
 */
import { describe, it, expect } from 'vitest';
import {
  ANSWER_FIELDS,
  stripTestAnswers,
  resolveCorrectText,
  isQuestionAnsweredCorrectly,
  gradeSubmission,
} from '../../server/utils/answerKey.js';

const test = {
  id: 't1',
  teacherId: 'teacher1',
  title: 'Matematika',
  questions: [
    { questionText: '2+2=?', options: ['3', '4', '5', '6'], correctOption: '4', correctAnswerIndex: 1, explanation: '2+2=4' },
    { questionText: '<p>Poytaxt?</p>', options: ['Toshkent', 'Samarqand', 'Buxoro', 'Xiva'], correctOption: 'A' },
    { questionText: '3*3=?', options: ['6', '9', '12', '3'], correctAnswerIndex: 1 },
  ],
};

describe('stripTestAnswers', () => {
  it("o'quvchi nusxasida javob maydonlari bo'lmaydi", () => {
    const stripped = stripTestAnswers(test);
    for (const q of stripped.questions) {
      for (const field of ANSWER_FIELDS) expect(q).not.toHaveProperty(field);
      expect(q.options.length).toBe(4);
      expect(q.questionText).toBeTruthy();
    }
    expect(stripped.title).toBe('Matematika');
  });

  it("asl (keshdagi) obyektni o'zgartirmaydi", () => {
    stripTestAnswers(test);
    expect(test.questions[0].correctOption).toBe('4');
    expect(test.questions[0].explanation).toBe('2+2=4');
  });
});

describe('resolveCorrectText', () => {
  it('matn, harf va indeks shakllarini qo\'llab-quvvatlaydi', () => {
    expect(resolveCorrectText(test.questions[0])).toBe('4');
    expect(resolveCorrectText(test.questions[1])).toBe('Toshkent');
    expect(resolveCorrectText(test.questions[2])).toBe('9');
    expect(resolveCorrectText({ options: ['x', 'y'], correctOption: 1 })).toBe('y');
  });
});

describe('isQuestionAnsweredCorrectly', () => {
  it("to'g'ri va noto'g'ri javoblarni ajratadi", () => {
    expect(isQuestionAnsweredCorrectly(test.questions[0], '4')).toBe(true);
    expect(isQuestionAnsweredCorrectly(test.questions[0], '5')).toBe(false);
    expect(isQuestionAnsweredCorrectly(test.questions[1], 'Toshkent')).toBe(true);
    expect(isQuestionAnsweredCorrectly(test.questions[2], '9')).toBe(true);
    expect(isQuestionAnsweredCorrectly(test.questions[2], undefined)).toBe(false);
  });
});

describe('gradeSubmission', () => {
  it("aralashtirilgan savollarni matni bo'yicha moslab baholaydi", () => {
    // O'quvchi savollarni boshqa tartibda va javobsiz ko'rgan
    const clientQuestions = stripTestAnswers(test).questions.slice().reverse();
    clientQuestions[0] = { ...clientQuestions[0], options: ['12', '3', '9', '6'] };
    const answers = { 0: '9', 1: 'Samarqand', 2: '4' };

    const r = gradeSubmission(test.questions, clientQuestions, answers);
    expect(r.score).toBe(2);
    expect(r.totalScore).toBe(3);
    expect(r.correctness).toEqual([true, false, true]);
    // Snapshot mijoz tartibida, o'quvchi ko'rgan variantlar tartibi bilan va to'g'ri javob bilan
    expect(r.questions[0].options).toEqual(['12', '3', '9', '6']);
    expect(r.questions[0].correctAnswerText).toBe('9');
    expect(r.questions[1].correctOption).toBe('Toshkent');
  });

  it("mijoz yuborgan soxta correctOption va score'ga ishonmaydi", () => {
    const forged = test.questions.map(q => ({ ...q, correctOption: 'xato' }));
    const r = gradeSubmission(test.questions, forged, { 0: 'xato', 1: 'xato', 2: 'xato' });
    expect(r.score).toBe(0);
    expect(r.questions[0].correctOption).toBe('4');
  });

  it("testda yo'q savollar ball bermaydi", () => {
    const r = gradeSubmission(test.questions, [{ questionText: 'Yolg\'on savol', options: ['a'] }], { 0: 'a' });
    expect(r.score).toBe(0);
    expect(r.correctness).toEqual([false]);
  });

  it("mijoz savollari bo'lmasa asl tartib bo'yicha baholaydi", () => {
    const r = gradeSubmission(test.questions, undefined, { 0: '4', 1: 'Toshkent', 2: '6' });
    expect(r.score).toBe(2);
    expect(r.correctness).toEqual([true, true, false]);
  });
});
