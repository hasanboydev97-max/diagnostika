/**
 * SuperAdmin API qatlami — barcha /admin/* so'rovlari shu yerda, tiplar bilan.
 */
import { getAuthHeaders } from '../../lib/auth';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export type Plan = 'free' | 'standard' | 'premium';
export type PlanStatus = 'active' | 'pending' | 'expired';

export interface AdminTeacher {
  _id: string;
  name: string;
  email: string;
  subject?: string;
  phone?: string;
  schoolName?: string;
  role: 'teacher' | 'admin';
  plan: Plan;
  planStatus: PlanStatus;
  requestedPlan: Exclude<Plan, 'free'> | null;
  paymentNote?: string;
  planExpiresAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  testCount: number;
}

export interface AdminTest {
  _id: string;
  id: string;
  title: string;
  subject?: string;
  grade?: string;
  isDiagnostic?: boolean;
  questionCount: number;
  createdAt: string;
  teacher: { name: string; email: string; subject?: string } | null;
}

export interface AdminResult {
  _id: string;
  id?: string;
  testId?: string;
  studentName: string;
  type: 'online' | 'diagnostic';
  percent: number;
  createdAt: string;
  test: { title: string; subject?: string } | null;
  teacher: { name: string } | null;
}

export interface AdminOverview {
  teachers: number;
  admins: number;
  plans: Record<Plan, number>;
  pendingRequests: number;
  expiringSoon: number;
  newTeachers7d: number;
  tests: number;
  onlineResults: number;
  diagnosticResults: number;
  results: number;
  activity: { date: string; count: number }[];
}

/** Server 401/403 qaytarsa — sessiya tugagan yoki admin emas. */
export class AdminAuthError extends Error {}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}/admin${path}`, {
    ...init,
    headers: { ...getAuthHeaders(), ...(init.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  // 401 — sessiya tugagan; 403 "Faqat admin uchun" — admin emas.
  // Boshqa 403 lar (masalan, adminni o'chirish) oddiy xato sifatida ko'rsatiladi.
  const notAdmin = res.status === 403 && /admin uchun/i.test(data?.error || '');
  if (res.status === 401 || notAdmin) throw new AdminAuthError(data?.error || "Ruxsat yo'q");
  if (!res.ok) throw new Error(data?.error || `Xatolik (${res.status})`);
  return data as T;
}

export const adminApi = {
  overview: () => request<AdminOverview>('/overview'),
  teachers: () => request<AdminTeacher[]>('/teachers'),
  tests: () => request<AdminTest[]>('/tests'),
  results: () => request<AdminResult[]>('/results'),

  updatePlan: (teacherId: string, plan: Plan, durationDays: number) =>
    request<{ success: boolean; teacher: AdminTeacher }>('/subscriptions/update-plan', {
      method: 'POST',
      body: JSON.stringify({ teacherId, plan, status: 'active', durationDays }),
    }),

  rejectRequest: (teacherId: string) =>
    request<{ success: boolean }>('/subscriptions/reject', {
      method: 'POST',
      body: JSON.stringify({ teacherId }),
    }),

  deleteTeacher: (teacherId: string) =>
    request<{ success: boolean; deletedTests: number }>(`/teachers/${encodeURIComponent(teacherId)}`, {
      method: 'DELETE',
    }),
};

// ─── Yordamchi funksiyalar ───────────────────────────────────────────────────
const DAY_MS = 24 * 60 * 60 * 1000;

export function daysLeft(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / DAY_MS);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  // uz-UZ lokali brauzerlarda turlicha (ba'zida ISO) chiqadi — formatni o'zimiz yig'amiz: 08.12.2026
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Obuna holati — "tugagan" ham hisobga olinadi (server buni faqat /me da yangilaydi). */
export type SubState = 'pending' | 'active' | 'expiring' | 'expired' | 'free';

export function subscriptionState(t: AdminTeacher): SubState {
  if (t.planStatus === 'pending' && t.requestedPlan) return 'pending';
  if (t.plan === 'free') return 'free';
  const left = daysLeft(t.planExpiresAt);
  if (t.planStatus === 'expired' || (left !== null && left < 0)) return 'expired';
  if (left !== null && left <= 7) return 'expiring';
  return 'active';
}

export function matchesQuery(q: string, ...fields: Array<string | undefined | null>) {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return fields.some(f => f?.toLowerCase().includes(needle));
}
