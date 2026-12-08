import mongoose from 'mongoose';
import { Teacher, OnlineTest, OnlineTestResult, Result } from '../models/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const isObjectId = id => mongoose.Types.ObjectId.isValid(String(id || ''));

/** Kutilmagan xatoda ichki tafsilotni (stack, DB xabari) mijozga chiqarmaslik. */
const serverError = (res, where, error) => {
  console.error(`[admin:${where}]`, error);
  res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
};

/** Natija foizini hisoblash: onlayn natijada `totalScore` — maksimal ball, diagnostikada — foiz. */
export const toPercent = (r, type) => {
  if (type === 'diagnostic') return Math.round(Number(r.totalScore) || 0);
  const max = Number(r.totalScore) || 0;
  const score = Number(r.score) || 0;
  return max > 0 ? Math.round((score / max) * 100) : 0;
};

// ─── Obunalar ────────────────────────────────────────────────────────────────
// Eski klientlar uchun saqlanadi; yangi SuperAdmin /teachers dan foydalanadi (bir xil ma'lumot).
export const getSubscriptions = async (_req, res) => {
  try {
    const teachers = await Teacher.find().select('-password').sort({ updatedAt: -1 }).lean();
    res.json(teachers);
  } catch (error) {
    serverError(res, 'getSubscriptions', error);
  }
};

export const updateSubscriptionPlan = async (req, res) => {
  try {
    const { teacherId, plan, status, durationDays } = req.body;
    if (!isObjectId(teacherId)) return res.status(400).json({ error: "Noto'g'ri o'qituvchi ID" });

    const planExpiresAt = plan === 'free' ? null : new Date(Date.now() + durationDays * DAY_MS);

    const updatedTeacher = await Teacher.findByIdAndUpdate(
      teacherId,
      {
        plan,
        planStatus: plan === 'free' ? 'active' : status,
        requestedPlan: null,
        paymentNote: '',
        planExpiresAt,
      },
      { new: true },
    ).select('-password').lean();

    if (!updatedTeacher) return res.status(404).json({ error: "O'qituvchi topilmadi" });

    console.info(`[admin] ${req.teacherId} → ${teacherId}: tarif=${plan}, muddat=${plan === 'free' ? '-' : durationDays + ' kun'}`);
    res.json({ success: true, teacher: updatedTeacher });
  } catch (error) {
    serverError(res, 'updateSubscriptionPlan', error);
  }
};

/** To'lov so'rovini rad etish: joriy tarif o'zgarmaydi, so'rov tozalanadi. */
export const rejectSubscriptionRequest = async (req, res) => {
  try {
    const { teacherId } = req.body || {};
    if (!isObjectId(teacherId)) return res.status(400).json({ error: "Noto'g'ri o'qituvchi ID" });

    const teacher = await Teacher.findById(teacherId).select('plan planExpiresAt');
    if (!teacher) return res.status(404).json({ error: "O'qituvchi topilmadi" });

    const expired = teacher.planExpiresAt && teacher.planExpiresAt < new Date();
    teacher.requestedPlan = null;
    teacher.paymentNote = '';
    teacher.planStatus = expired ? 'expired' : 'active';
    await teacher.save();

    console.info(`[admin] ${req.teacherId} → ${teacherId}: to'lov so'rovi rad etildi`);
    res.json({ success: true });
  } catch (error) {
    serverError(res, 'rejectSubscriptionRequest', error);
  }
};

// ─── Statistika ──────────────────────────────────────────────────────────────
export const getStats = async (_req, res) => {
  try {
    const [teachers, tests, online, offline] = await Promise.all([
      Teacher.countDocuments(),
      OnlineTest.countDocuments(),
      OnlineTestResult.countDocuments(),
      Result.countDocuments(),
    ]);
    res.json({ teachers, tests, results: online + offline });
  } catch (error) {
    serverError(res, 'getStats', error);
  }
};

/**
 * Boshqaruv paneli uchun yig'ma ko'rsatkichlar — bitta so'rovda.
 * Kunlik faollik: oxirgi 14 kun ichidagi natijalar soni (onlayn + diagnostika).
 */
export const getOverview = async (_req, res) => {
  try {
    const now = new Date();
    // Kunlar Toshkent vaqti (UTC+5) bo'yicha: server qaysi zonada ishlashidan qat'i nazar
    const TZ_MS = 5 * 60 * 60 * 1000;
    const dayKeys = Array.from({ length: 14 }, (_, i) =>
      new Date(now.getTime() - (13 - i) * DAY_MS + TZ_MS).toISOString().slice(0, 10));
    const since14 = new Date(`${dayKeys[0]}T00:00:00+05:00`);
    const since7 = new Date(now.getTime() - 7 * DAY_MS);
    const in7 = new Date(now.getTime() + 7 * DAY_MS);

    const perDay = model => model.aggregate([
      { $match: { createdAt: { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+05:00' } }, count: { $sum: 1 } } },
    ]);

    const [
      teachers, admins, planCounts, pendingRequests, expiringSoon, newTeachers7d,
      tests, onlineResults, diagnosticResults, onlineDaily, diagDaily,
    ] = await Promise.all([
      Teacher.countDocuments(),
      Teacher.countDocuments({ role: 'admin' }),
      Teacher.aggregate([{ $group: { _id: '$plan', count: { $sum: 1 } } }]),
      Teacher.countDocuments({ planStatus: 'pending' }),
      Teacher.countDocuments({ plan: { $ne: 'free' }, planExpiresAt: { $gte: now, $lte: in7 } }),
      Teacher.countDocuments({ createdAt: { $gte: since7 } }),
      OnlineTest.countDocuments(),
      OnlineTestResult.countDocuments(),
      Result.countDocuments(),
      perDay(OnlineTestResult),
      perDay(Result),
    ]);

    const plans = { free: 0, standard: 0, premium: 0 };
    for (const { _id, count } of planCounts) plans[_id || 'free'] = (plans[_id || 'free'] || 0) + count;

    const dailyMap = {};
    for (const { _id, count } of [...onlineDaily, ...diagDaily]) dailyMap[_id] = (dailyMap[_id] || 0) + count;
    const activity = dayKeys.map(date => ({ date, count: dailyMap[date] || 0 }));

    res.json({
      teachers, admins, plans, pendingRequests, expiringSoon, newTeachers7d,
      tests, onlineResults, diagnosticResults, results: onlineResults + diagnosticResults,
      activity,
    });
  } catch (error) {
    serverError(res, 'getOverview', error);
  }
};

// ─── O'qituvchilar ───────────────────────────────────────────────────────────
export const getTeachers = async (_req, res) => {
  try {
    const [teachers, testCountsRaw] = await Promise.all([
      Teacher.find().select('-password').sort({ _id: -1 }).lean(),
      // N+1 o'rniga bitta aggregate
      OnlineTest.aggregate([{ $group: { _id: '$teacherId', count: { $sum: 1 } } }]),
    ]);
    const testCountMap = Object.fromEntries(testCountsRaw.map(({ _id, count }) => [String(_id), count]));

    res.json(teachers.map(t => ({ ...t, testCount: testCountMap[String(t._id)] || 0 })));
  } catch (error) {
    serverError(res, 'getTeachers', error);
  }
};

export const deleteTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return res.status(400).json({ error: "Noto'g'ri o'qituvchi ID" });
    if (String(id) === String(req.teacherId)) {
      return res.status(403).json({ error: "O'zingizni o'chira olmaysiz" });
    }

    const teacher = await Teacher.findById(id).select('role name email');
    if (!teacher) return res.status(404).json({ error: "O'qituvchi topilmadi" });
    if (teacher.role === 'admin') {
      return res.status(403).json({ error: "Admin huquqiga ega foydalanuvchini o'chirish mumkin emas" });
    }

    const { deletedCount } = await OnlineTest.deleteMany({ teacherId: id });
    await Teacher.findByIdAndDelete(id);

    console.info(`[admin] ${req.teacherId} o'qituvchini o'chirdi: ${teacher.email} (${deletedCount} ta test)`);
    res.json({ success: true, deletedTests: deletedCount, message: "O'qituvchi muvaffaqiyatli o'chirildi" });
  } catch (error) {
    serverError(res, 'deleteTeacher', error);
  }
};

// ─── Testlar ─────────────────────────────────────────────────────────────────
// Avval barcha testlar savollari bilan birga yuborilardi (bir necha MB). Endi faqat savollar soni.
export const getTests = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 500, 1000);
    const tests = await OnlineTest.aggregate([
      { $sort: { createdAt: -1 } },
      { $limit: limit },
      {
        $project: {
          id: 1, title: 1, subject: 1, grade: 1, teacherId: 1, createdAt: 1,
          isDiagnostic: 1, durationMinutes: 1,
          questionCount: { $size: { $ifNull: ['$questions', []] } },
        },
      },
    ]);

    const teacherIds = [...new Set(tests.map(t => t.teacherId).filter(isObjectId))];
    const teachers = await Teacher.find({ _id: { $in: teacherIds } }).select('name email subject').lean();
    const teacherMap = Object.fromEntries(teachers.map(t => [t._id.toString(), t]));

    res.json(tests.map(test => ({ ...test, teacher: teacherMap[String(test.teacherId)] || null })));
  } catch (error) {
    serverError(res, 'getTests', error);
  }
};

// ─── Natijalar ───────────────────────────────────────────────────────────────
// Onlayn va diagnostika natijalari birga, foiz serverda hisoblanadi.
export const getResults = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 200, 1000);
    const [online, diagnostic] = await Promise.all([
      OnlineTestResult.find().sort({ createdAt: -1 }).limit(limit)
        .select('id testId studentName score totalScore createdAt').lean(),
      Result.find().sort({ createdAt: -1 }).limit(limit)
        .select('id studentName grade totalScore createdAt').lean(),
    ]);

    const testIds = [...new Set(online.map(r => r.testId).filter(Boolean))];
    const validObjectIds = testIds.filter(isObjectId);
    const testsRaw = testIds.length
      ? await OnlineTest.find({
        $or: [
          ...(validObjectIds.length ? [{ _id: { $in: validObjectIds } }] : []),
          { id: { $in: testIds } },
        ],
      }).select('title subject teacherId id').lean()
      : [];

    const testMap = {};
    for (const t of testsRaw) {
      if (t.id) testMap[t.id] = t;
      testMap[t._id.toString()] = t;
    }

    const teacherIds = [...new Set(testsRaw.map(t => t.teacherId).filter(isObjectId))];
    const teachersRaw = await Teacher.find({ _id: { $in: teacherIds } }).select('name').lean();
    const teacherMap = Object.fromEntries(teachersRaw.map(t => [t._id.toString(), t]));

    const enriched = [
      ...online.map(r => {
        const test = testMap[r.testId] || null;
        return {
          ...r,
          type: 'online',
          percent: toPercent(r, 'online'),
          test: test ? { title: test.title, subject: test.subject } : null,
          teacher: test ? teacherMap[String(test.teacherId)] || null : null,
        };
      }),
      ...diagnostic.map(r => ({
        ...r,
        type: 'diagnostic',
        percent: toPercent(r, 'diagnostic'),
        test: { title: `Diagnostika${r.grade ? ` · ${r.grade}-sinf` : ''}` },
        teacher: null,
      })),
    ]
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, limit);

    res.json(enriched);
  } catch (error) {
    serverError(res, 'getResults', error);
  }
};
