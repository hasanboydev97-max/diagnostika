/**
 * Tarif (plan) bo'yicha yagona qoida.
 *
 * Platforma egasi — `role: 'admin'` hisobi — doim Premium: muddati tugamaydi,
 * to'lov so'ralmaydi, barcha premium imkoniyatlar ochiq. Admin roli faqat
 * bazada beriladi (ro'yxatdan o'tishda har doim 'teacher'), shuning uchun
 * uni foydalanuvchi o'zi o'zgartira olmaydi.
 *
 * Oddiy o'qituvchilar uchun mantiq avvalgidek: bazadagi `plan` maydoni.
 */

/** Hisob doimiy premiummi (admin) */
export const isAlwaysPremium = (teacher) => teacher?.role === 'admin';

/** Tekshiruvlarda ishlatiladigan amaldagi tarif: 'free' | 'standard' | 'premium' */
export const effectivePlan = (teacher) => {
  if (!teacher) return 'free';
  if (isAlwaysPremium(teacher)) return 'premium';
  return teacher.plan || 'free';
};

/**
 * Klientga yuboriladigan o'qituvchi obyektiga admin uchun premium holatni qo'yadi.
 * Mongoose hujjati ham, oddiy obyekt ham qabul qilinadi; asl hujjat o'zgarmaydi.
 */
export const withEffectivePlan = (teacher) => {
  if (!teacher) return teacher;
  const plain = typeof teacher.toObject === 'function' ? teacher.toObject() : { ...teacher };
  if (!isAlwaysPremium(plain)) return plain;
  return { ...plain, plan: 'premium', planStatus: 'active', planExpiresAt: null, requestedPlan: null };
};
