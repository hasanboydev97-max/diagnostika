/**
 * Unit Tests — onlayn test yaratish so'rovining server validatsiyasi
 */
import { describe, it, expect } from 'vitest';
import { serverSchemas } from '../../server/middleware/validate.js';

const schema = serverSchemas.createTest;
const q = (over = {}) => ({ questionText: '2+2=?', options: ['3', '4', '5', '6'], correctOption: '4', ...over });

describe('createTest schema', () => {
  it("CreateTest sahifasi yuboradigan shaklni qabul qiladi va qo'shimcha savol maydonlarini saqlaydi", () => {
    const r = schema.safeParse({
      id: 'test_1', title: 'Matematika', subject: 'Matematika',
      questions: [q({ topic: 'Arifmetika', type: 'multiple_choice' })],
      durationMinutes: 40, startTime: null, endTime: null,
    });
    expect(r.success).toBe(true);
    expect(r.data.questions[0].topic).toBe('Arifmetika');
  });

  it("AI diagnostika modalining shaklini (raqamli correctOption, isDiagnostic) qabul qiladi", () => {
    const r = schema.safeParse({
      title: '5-sinf diagnostika', grade: '5', isDiagnostic: true, durationMinutes: null,
      questions: [q({ correctOption: 1, blueprintId: 3, explanation: '' })],
    });
    expect(r.success).toBe(true);
  });

  it("sarlavhasiz, savolsiz yoki 200 dan ortiq savolli testni rad etadi", () => {
    expect(schema.safeParse({ title: '', questions: [q()] }).success).toBe(false);
    expect(schema.safeParse({ title: 'T', questions: [] }).success).toBe(false);
    expect(schema.safeParse({ title: 'T', questions: Array.from({ length: 201 }, () => q()) }).success).toBe(false);
  });

  it("noto'g'ri vaqt limiti va teskari vaqt oralig'ini rad etadi", () => {
    expect(schema.safeParse({ title: 'T', questions: [q()], durationMinutes: -5 }).success).toBe(false);
    expect(schema.safeParse({
      title: 'T', questions: [q()],
      startTime: '2026-12-10T10:00:00.000Z', endTime: '2026-12-10T09:00:00.000Z',
    }).success).toBe(false);
  });

  it('bitta variantli savolni rad etadi', () => {
    expect(schema.safeParse({ title: 'T', questions: [q({ options: ['4'] })] }).success).toBe(false);
  });
});
