import { describe, it, expect } from 'vitest';
import { formatDate, formatDateTime } from './formatDate';

describe('formatDate', () => {
  it("kun.oy.yil ko'rinishida", () => {
    expect(formatDate(new Date(2026, 11, 11))).toBe('11.12.2026');
    expect(formatDate(new Date(2026, 0, 5))).toBe('05.01.2026');
    expect(formatDateTime(new Date(2026, 11, 11, 9, 5))).toBe('11.12.2026, 09:05');
  });
  it("noto'g'ri qiymatda bo'sh satr", () => {
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('not a date')).toBe('');
    expect(formatDateTime(null)).toBe('');
  });
});
