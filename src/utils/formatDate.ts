/**
 * Sana O'zbekistonda odatiy ko'rinishda: 11.12.2026 (kun.oy.yil).
 * Brauzer tiliga bog'liq emas — "12/11/2026" kabi chalkash yozuv chiqmaydi.
 */
const pad = (n: number) => String(n).padStart(2, '0');

export function formatDate(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** 11.12.2026, 14:05 */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  const date = formatDate(value);
  if (!date) return '';
  const d = value instanceof Date ? value : new Date(value as string | number);
  return `${date}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
