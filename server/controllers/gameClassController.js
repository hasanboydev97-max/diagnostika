/**
 * O'yinlar sinfi: o'qituvchi sinf kodi yaratadi, o'quvchi kod + ism bilan kiradi,
 * javoblar saqlanadi va o'qituvchi hisobot/reytingni ko'radi.
 */
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import GameClass from '../models/GameClass.js';
import GameAnswer from '../models/GameAnswer.js';
import { Teacher } from '../models/index.js';
import { PLAYER_NAME_RE } from '../config/games.js';
import { escapeRegex } from '../utils/regexUtils.js';

const isObjectId = id => mongoose.Types.ObjectId.isValid(String(id || ''));

const TOKEN_PURPOSE = 'game_student';
// O'quvchi ismi va sinfi telefonda saqlanadi — token uzoq yashaydi (u faqat o'z sinfiga javob yozishga ruxsat beradi)
const TOKEN_TTL = '30d';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O, 1/I adashmasligi uchun yo'q
const MAX_CLASSES_PER_TEACHER = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Javob yuborishi mumkin bo'lgan o'yinlar */
export const ANSWER_GAME_IDS = [
  'english-words', 'russian-words', 'spelling-bee', 'global-trivia', 'flag-quiz',
  'match-master', 'formula-chain', 'word-blast', 'mistake-inspector', 'math-ninja', 'chess-puzzle', 'penalty', 'globe-pin', 'pc-build', 'arqon-tortish', 'dokoncha', 'bogbon',
];

const secret = () => {
  if (!process.env.JWT_SECRET) throw new Error('CRITICAL: JWT_SECRET is not set');
  return process.env.JWT_SECRET;
};
const serverError = (res, where, error) => {
  console.error(`[GameClass:${where}]`, error);
  res.status(500).json({ message: 'Server xatosi' });
};
const cleanName = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ');
const studentKey = s => cleanName(s).toLowerCase();

const newCode = () => Array.from(crypto.randomBytes(6), b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

/** O'qituvchi premium bo'lsa (yoki admin) o'yinlar sinfi ishlaydi */
async function teacherCanHostGames(teacherId) {
  if (!mongoose.Types.ObjectId.isValid(String(teacherId))) return false;
  const t = await Teacher.findById(teacherId).select('plan role planExpiresAt').lean();
  if (!t) return false;
  if (t.role === 'admin') return true;
  const notExpired = !t.planExpiresAt || new Date(t.planExpiresAt) > new Date();
  return t.plan === 'premium' && notExpired;
}

/** X-Game-Token sarlavhasidagi o'quvchi tokeni; yaroqsiz bo'lsa null */
export function readStudentToken(req) {
  const token = req.headers['x-game-token'];
  if (!token || typeof token !== 'string') return null;
  try {
    const d = jwt.verify(token, secret());
    return d?.purpose === TOKEN_PURPOSE && d.classId && d.name ? d : null;
  } catch {
    return null;
  }
}

// ─── O'qituvchi: sinflar ─────────────────────────────────────────────────────

export const createClass = async (req, res) => {
  try {
    const name = cleanName(req.body?.name).slice(0, 60);
    if (!name) return res.status(400).json({ message: 'Sinf nomini kiriting (masalan: 7-A)' });
    if (!(await teacherCanHostGames(req.teacherId))) {
      return res.status(403).json({ message: "O'yinlar sinfi Premium tarifda mavjud" });
    }
    if ((await GameClass.countDocuments({ teacherId: String(req.teacherId) })) >= MAX_CLASSES_PER_TEACHER) {
      return res.status(400).json({ message: `Ko'pi bilan ${MAX_CLASSES_PER_TEACHER} ta sinf yaratish mumkin` });
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const cls = await GameClass.create({ code: newCode(), teacherId: String(req.teacherId), name });
        return res.status(201).json({ id: String(cls._id), code: cls.code, name: cls.name, isActive: cls.isActive });
      } catch (e) {
        if (e?.code !== 11000) throw e; // kod band bo'lsa — qayta urinamiz
      }
    }
    return res.status(500).json({ message: "Kod yaratib bo'lmadi, qayta urinib ko'ring" });
  } catch (error) { serverError(res, 'create', error); }
};

export const listClasses = async (req, res) => {
  try {
    const classes = await GameClass.find({ teacherId: String(req.teacherId) }).sort({ createdAt: -1 }).lean();
    const ids = classes.map(c => String(c._id));
    const stats = ids.length ? await GameAnswer.aggregate([
      { $match: { classId: { $in: ids } } },
      { $group: { _id: '$classId', answers: { $sum: 1 }, students: { $addToSet: '$studentKey' }, lastAt: { $max: '$createdAt' } } },
    ]) : [];
    const byId = Object.fromEntries(stats.map(s => [s._id, s]));
    res.json(classes.map(c => ({
      id: String(c._id), code: c.code, name: c.name, isActive: c.isActive, createdAt: c.createdAt,
      answers: byId[String(c._id)]?.answers || 0,
      students: byId[String(c._id)]?.students?.length || 0,
      lastAt: byId[String(c._id)]?.lastAt || null,
    })));
  } catch (error) { serverError(res, 'list', error); }
};

export const updateClass = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Noto'g'ri ID" });
    const cls = await GameClass.findOne({ _id: req.params.id, teacherId: String(req.teacherId) });
    if (!cls) return res.status(404).json({ message: 'Sinf topilmadi' });
    if (req.body?.name !== undefined) {
      const name = cleanName(req.body.name).slice(0, 60);
      if (!name) return res.status(400).json({ message: "Sinf nomi bo'sh bo'lmasin" });
      cls.name = name;
    }
    if (typeof req.body?.isActive === 'boolean') cls.isActive = req.body.isActive;
    await cls.save();
    res.json({ ok: true });
  } catch (error) { serverError(res, 'update', error); }
};

// ─── O'quvchi: kirish, sessiya, javoblar ─────────────────────────────────────

/**
 * O'quvchi sinfga kiradi: sinfni ro'yxatdan tanlaydi (classId) va ism-familiyasini yozadi — kod shart emas.
 * Avval tarqatilgan havola/QR lar uchun eski usul (6 belgilik kod) ham ishlaydi.
 */
export const joinClass = async (req, res) => {
  try {
    const classId = String(req.body?.classId || '').trim();
    const code = String(req.body?.code || '').trim().toUpperCase();
    const name = cleanName(req.body?.name);
    if (!PLAYER_NAME_RE.test(name)) return res.status(400).json({ message: "Ism-familiyangizni to'g'ri kiriting (1–30 harf)" });

    let cls = null;
    if (classId) {
      if (!isObjectId(classId)) return res.status(400).json({ message: "Sinf noto'g'ri tanlangan" });
      cls = await GameClass.findOne({ _id: classId, isActive: true }).lean();
    } else if (/^[A-Z0-9]{6}$/.test(code)) {
      cls = await GameClass.findOne({ code, isActive: true }).lean();
    } else {
      return res.status(400).json({ message: 'Sinfingizni tanlang' });
    }
    if (!cls) return res.status(404).json({ message: "Bu sinf topilmadi yoki yopilgan. O'qituvchingizdan so'rang." });
    if (!(await teacherCanHostGames(cls.teacherId))) {
      return res.status(403).json({ message: "O'qituvchingizning tarifi faol emas" });
    }
    const token = jwt.sign({ purpose: TOKEN_PURPOSE, classId: String(cls._id), code: cls.code, name }, secret(), { expiresIn: TOKEN_TTL });
    res.json({ token, classId: String(cls._id), code: cls.code, name, className: cls.name });
  } catch (error) { serverError(res, 'join', error); }
};

/**
 * Sinflar katalogi (ochiq): o'quvchi o'z sinfini topishi uchun.
 *  - ?t=<o'qituvchi ID> — o'qituvchining umumiy havolasi: faqat uning sinflari;
 *  - ?q=<maktab yoki o'qituvchi nomi> (kamida 2 harf) — qidiruv.
 * Faqat faol sinflar va tarifi faol (premium) o'qituvchilar ko'rsatiladi; o'quvchilar haqida ma'lumot qaytmaydi.
 */
export const classDirectory = async (req, res) => {
  try {
    const t = String(req.query.t || '').trim();
    const q = String(req.query.q || '').trim().slice(0, 60);
    let teachers = [];
    const fields = 'name schoolName plan role planExpiresAt';
    if (t) {
      if (!isObjectId(t)) return res.json({ classes: [] });
      teachers = await Teacher.find({ _id: t }).select(fields).lean();
    } else if (q.length >= 2) {
      const rx = new RegExp(escapeRegex(q), 'i');
      teachers = await Teacher.find({ $or: [{ schoolName: rx }, { name: rx }] }).select(fields).limit(20).lean();
    } else {
      return res.json({ classes: [] });
    }
    const now = new Date();
    const hosts = teachers.filter(x => x.role === 'admin' || (x.plan === 'premium' && (!x.planExpiresAt || new Date(x.planExpiresAt) > now)));
    if (!hosts.length) return res.json({ classes: [] });
    const byId = Object.fromEntries(hosts.map(x => [String(x._id), x]));
    const classes = await GameClass.find({ teacherId: { $in: Object.keys(byId) }, isActive: true })
      .select('name teacherId').sort({ name: 1 }).limit(100).lean();
    res.json({
      classes: classes.map(c => ({
        id: String(c._id),
        name: c.name,
        teacherName: byId[c.teacherId]?.name || '',
        schoolName: byId[c.teacherId]?.schoolName || '',
      })),
    });
  } catch (error) { serverError(res, 'directory', error); }
};

export const getStudentSession = async (req, res) => {
  try {
    const s = readStudentToken(req);
    if (!s) return res.status(401).json({ message: 'Sinf sessiyasi tugagan. Qayta kiring.' });
    const cls = await GameClass.findById(s.classId).lean();
    if (!cls?.isActive) return res.status(401).json({ message: "Sinf o'chirilgan" });
    if (!(await teacherCanHostGames(cls.teacherId))) return res.status(403).json({ message: "O'qituvchingizning tarifi faol emas" });
    res.json({ code: cls.code, className: cls.name, name: s.name });
  } catch (error) { serverError(res, 'session', error); }
};

export const submitAnswers = async (req, res) => {
  try {
    const s = readStudentToken(req);
    if (!s) return res.status(401).json({ message: 'Sinf sessiyasi tugagan' });
    const list = req.body?.answers;
    if (!Array.isArray(list) || list.length === 0 || list.length > 50) {
      return res.status(400).json({ message: "1–50 ta javob yuboring" });
    }
    const cls = await GameClass.findById(s.classId).select('teacherId isActive').lean();
    if (!cls?.isActive) return res.status(401).json({ message: "Sinf o'chirilgan" });

    const docs = list
      .filter(a => a && ANSWER_GAME_IDS.includes(a.gameId) && typeof a.isCorrect === 'boolean')
      .map(a => ({
        classId: s.classId,
        teacherId: cls.teacherId,
        studentName: s.name,
        studentKey: studentKey(s.name),
        gameId: a.gameId,
        contentId: typeof a.contentId === 'string' ? a.contentId.slice(0, 64) : null,
        subject: typeof a.subject === 'string' ? a.subject.slice(0, 100) : '',
        topic: typeof a.topic === 'string' ? a.topic.slice(0, 150) : '',
        isCorrect: a.isCorrect,
        timeMs: Number.isFinite(a.timeMs) && a.timeMs >= 0 ? Math.min(Math.round(a.timeMs), 600000) : null,
      }));
    if (docs.length) await GameAnswer.insertMany(docs, { ordered: false });
    res.status(201).json({ saved: docs.length });
  } catch (error) { serverError(res, 'answers', error); }
};

/** O'quvchilar reytingi: to'g'ri javoblar soni, keyin aniqlik */
async function rankStudents(match, limit = 50) {
  return GameAnswer.aggregate([
    { $match: match },
    { $group: {
      _id: { classId: '$classId', student: '$studentKey' },
      name: { $last: '$studentName' }, answers: { $sum: 1 },
      correct: { $sum: { $cond: ['$isCorrect', 1, 0] } },
    } },
    { $addFields: { accuracy: { $round: [{ $multiply: [{ $divide: ['$correct', '$answers'] }, 100] }, 0] } } },
    { $sort: { correct: -1, accuracy: -1 } },
    { $limit: limit },
  ]);
}

export const studentClassLeaderboard = async (req, res) => {
  try {
    const s = readStudentToken(req);
    if (!s) return res.status(401).json({ message: 'Sinf sessiyasi tugagan' });
    const since = new Date(Date.now() - 30 * DAY_MS);
    const rows = await rankStudents({ classId: s.classId, createdAt: { $gte: since } });
    res.json(rows.map((r, i) => ({ rank: i + 1, name: r.name, correct: r.correct, accuracy: r.accuracy, me: r._id.student === studentKey(s.name) })));
  } catch (error) { serverError(res, 'class-leaderboard', error); }
};

// ─── O'qituvchi: hisobot va maktab reytingi ──────────────────────────────────

export const classReport = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ message: "Noto'g'ri ID" });
    const cls = await GameClass.findOne({ _id: req.params.id, teacherId: String(req.teacherId) }).lean();
    if (!cls) return res.status(404).json({ message: 'Sinf topilmadi' });

    const days = Math.min(365, Math.max(1, Number.parseInt(req.query.days, 10) || 30));
    const match = { classId: String(cls._id), createdAt: { $gte: new Date(Date.now() - days * DAY_MS) } };
    const topicKey = { subject: '$subject', topic: '$topic', gameId: '$gameId' };

    const [students, topics, studentTopics, games] = await Promise.all([
      GameAnswer.aggregate([
        { $match: match },
        { $group: {
          _id: '$studentKey', name: { $last: '$studentName' }, answers: { $sum: 1 },
          correct: { $sum: { $cond: ['$isCorrect', 1, 0] } }, avgTimeMs: { $avg: '$timeMs' }, lastAt: { $max: '$createdAt' },
        } },
        { $addFields: { accuracy: { $round: [{ $multiply: [{ $divide: ['$correct', '$answers'] }, 100] }, 0] } } },
        { $sort: { correct: -1, accuracy: -1 } },
      ]),
      GameAnswer.aggregate([
        { $match: match },
        { $group: { _id: topicKey, answers: { $sum: 1 }, wrong: { $sum: { $cond: ['$isCorrect', 0, 1] } } } },
        { $addFields: { errorRate: { $round: [{ $multiply: [{ $divide: ['$wrong', '$answers'] }, 100] }, 0] } } },
        { $sort: { wrong: -1, errorRate: -1 } },
        { $limit: 30 },
      ]),
      GameAnswer.aggregate([
        { $match: { ...match, isCorrect: false } },
        { $group: { _id: { student: '$studentKey', subject: '$subject', topic: '$topic', gameId: '$gameId' }, wrong: { $sum: 1 } } },
        { $sort: { wrong: -1 } },
      ]),
      GameAnswer.aggregate([
        { $match: match },
        { $group: { _id: '$gameId', answers: { $sum: 1 }, correct: { $sum: { $cond: ['$isCorrect', 1, 0] } } } },
        { $sort: { answers: -1 } },
      ]),
    ]);

    // Har o'quvchi uchun eng ko'p xato qilingan 3 ta mavzu
    const weakByStudent = {};
    for (const t of studentTopics) {
      const list = (weakByStudent[t._id.student] ||= []);
      if (list.length < 3) list.push({ subject: t._id.subject, topic: t._id.topic, gameId: t._id.gameId, wrong: t.wrong });
    }

    res.json({
      class: { id: String(cls._id), code: cls.code, name: cls.name, isActive: cls.isActive },
      days,
      students: students.map((s, i) => ({
        rank: i + 1, name: s.name, answers: s.answers, correct: s.correct, accuracy: s.accuracy,
        avgTimeSec: s.avgTimeMs ? Math.round(s.avgTimeMs / 100) / 10 : null, lastAt: s.lastAt,
        weakTopics: weakByStudent[s._id] || [],
      })),
      topics: topics.map(t => ({ ...t._id, answers: t.answers, wrong: t.wrong, errorRate: t.errorRate })),
      games: games.map(g => ({ gameId: g._id, answers: g.answers, correct: g.correct })),
    });
  } catch (error) { serverError(res, 'report', error); }
};

export const schoolLeaderboard = async (req, res) => {
  try {
    const me = await Teacher.findById(req.teacherId).select('schoolName').lean();
    const school = String(me?.schoolName || '').trim();
    // Maktab nomi profilda ko'rsatilgan bo'lsa — shu maktab o'qituvchilarining barcha sinflari; aks holda o'z sinflari
    const teacherIds = school
      ? (await Teacher.find({ schoolName: school }).select('_id').lean()).map(t => String(t._id))
      : [String(req.teacherId)];
    const classes = await GameClass.find({ teacherId: { $in: teacherIds } }).select('_id name').lean();
    const nameById = Object.fromEntries(classes.map(c => [String(c._id), c.name]));
    const since = new Date(Date.now() - 30 * DAY_MS);
    const rows = classes.length
      ? await rankStudents({ classId: { $in: Object.keys(nameById) }, createdAt: { $gte: since } })
      : [];
    res.json({
      school: school || null,
      rows: rows.map((r, i) => ({ rank: i + 1, name: r.name, className: nameById[r._id.classId] || '', correct: r.correct, accuracy: r.accuracy })),
    });
  } catch (error) { serverError(res, 'school-leaderboard', error); }
};
