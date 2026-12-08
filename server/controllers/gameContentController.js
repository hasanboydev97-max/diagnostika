import mongoose from 'mongoose';
import GameContent from '../models/GameContent.js';
import { GAME_CONTENT, CONTENT_GAME_IDS, validateContentItem } from '../config/gameContent.js';
import { getOptionalUser } from '../middleware/auth.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { executeResilientTextGen } from '../services/aiOrchestrator.js';

const isObjectId = id => mongoose.Types.ObjectId.isValid(String(id || ''));
const clampInt = (v, min, max, def) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** O'yinga beriladigan ko'rinish: payload + meta (createdBy kabi ichki maydonlarsiz) */
const toPublic = d => ({
  id: String(d._id),
  ...d.payload,
  _meta: { subject: d.subject, grade: d.grade, topic: d.topic, difficulty: d.difficulty },
});

/** O'qituvchi kontenti kimga ko'rinadi: o'zi (token) yoki uning sinf kodi orqali kirgan o'quvchi */
async function resolveViewerTeacherId(req) {
  const user = getOptionalUser(req);
  if (user) return user.id;
  const classCode = String(req.query.classCode || '').trim().toUpperCase();
  if (!classCode) return null;
  try {
    const { default: GameClass } = await import('../models/GameClass.js');
    const cls = await GameClass.findOne({ code: classCode, isActive: true }).select('teacherId').lean();
    return cls?.teacherId || null;
  } catch {
    return null; // 3-bosqich modeli hali yo'q bo'lsa
  }
}

// ─── GET /api/games/content/:gameId — o'yin uchun tasodifiy kontent (ochiq) ──
export const getGameContent = async (req, res) => {
  try {
    const { gameId } = req.params;
    if (!CONTENT_GAME_IDS.includes(gameId)) return res.status(400).json({ message: "Noma'lum o'yin" });

    const teacherId = await resolveViewerTeacherId(req);
    const match = {
      gameId,
      isActive: true,
      $or: [{ visibility: 'global' }, ...(teacherId ? [{ visibility: 'teacher', createdBy: teacherId }] : [])],
    };
    if (req.query.subject) match.subject = String(req.query.subject).slice(0, 100);
    if (req.query.topic) match.topic = String(req.query.topic).slice(0, 150);
    if (req.query.grade) match.grade = clampInt(req.query.grade, 1, 11, null);
    if (req.query.difficulty) match.difficulty = clampInt(req.query.difficulty, 1, 3, 2);
    if (req.query.categoryKey) match['payload.categoryKey'] = String(req.query.categoryKey).slice(0, 30);
    if (req.query.level) match['payload.level'] = clampInt(req.query.level, 1, 5, 1);
    const limit = clampInt(req.query.limit, 1, 200, 50);

    const docs = await GameContent.aggregate([{ $match: match }, { $sample: { size: limit } }]);
    return res.json({ items: docs.map(toPublic), count: docs.length });
  } catch (error) {
    console.error('[GameContent] get error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// ─── Muharrir (o'qituvchi/admin) ───────────────────────────────────────────

/** O'qituvchi o'zinikini, admin hammasini tahrirlay oladi; seed/global kontentni faqat admin */
const canEdit = (req, doc) =>
  req.userRole === 'admin' || (doc.visibility === 'teacher' && String(doc.createdBy) === String(req.teacherId));

// GET /api/games/content-manage — ro'yxat, filtr va sahifalash
export const listContent = async (req, res) => {
  try {
    const { gameId } = req.query;
    if (!CONTENT_GAME_IDS.includes(gameId)) return res.status(400).json({ message: "O'yinni tanlang" });

    const filter = { gameId };
    // O'qituvchi: global kontent + o'z kontenti; admin: hammasi
    if (req.userRole !== 'admin') {
      filter.$or = [{ visibility: 'global' }, { visibility: 'teacher', createdBy: String(req.teacherId) }];
    }
    if (req.query.subject) filter.subject = String(req.query.subject).slice(0, 100);
    if (req.query.topic) filter.topic = String(req.query.topic).slice(0, 150);
    if (req.query.grade) filter.grade = clampInt(req.query.grade, 1, 11, null);
    if (req.query.mine === '1') filter.createdBy = String(req.teacherId);
    if (req.query.q) {
      const rx = new RegExp(escapeRegex(String(req.query.q).slice(0, 100)), 'i');
      filter.$and = [{ $or: [
        { 'payload.uzbek': rx }, { 'payload.english': rx }, { 'payload.russian': rx }, { 'payload.word': rx },
        { 'payload.question': rx }, { 'payload.name': rx }, { 'payload.capital': rx }, { 'payload.itemA': rx },
        { 'payload.itemB': rx }, { 'payload.title': rx }, { topic: rx },
      ] }];
    }
    const page = clampInt(req.query.page, 1, 10000, 1);
    const pageSize = clampInt(req.query.pageSize, 1, 100, 25);

    const [items, total] = await Promise.all([
      GameContent.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      GameContent.countDocuments(filter),
    ]);
    return res.json({
      items: items.map(d => ({
        id: String(d._id), gameId: d.gameId, payload: d.payload, subject: d.subject, grade: d.grade, topic: d.topic,
        difficulty: d.difficulty, language: d.language, isActive: d.isActive, visibility: d.visibility,
        source: d.source, mine: String(d.createdBy) === String(req.teacherId), editable: canEdit(req, d),
        updatedAt: d.updatedAt,
      })),
      total, page, pageSize,
    });
  } catch (error) {
    console.error('[GameContent] list error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

const ownerFields = req => ({
  createdBy: String(req.teacherId),
  // Admin qo'shgan kontent hammaga ko'rinadi, o'qituvchiniki — o'zi va uning sinfiga
  visibility: req.userRole === 'admin' ? 'global' : 'teacher',
});

// POST /api/games/content-manage — bitta element qo'shish
export const createContent = async (req, res) => {
  try {
    const r = validateContentItem(req.body?.gameId, req.body);
    if (!r.ok) return res.status(400).json({ message: r.message });
    const doc = await GameContent.create({ ...r.value, ...ownerFields(req), source: 'manual' });
    return res.status(201).json({ id: String(doc._id) });
  } catch (error) {
    console.error('[GameContent] create error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// POST /api/games/content-manage/bulk — ommaviy qo'shish (Excel/CSV import yoki AI takliflari)
export const bulkCreateContent = async (req, res) => {
  try {
    const { gameId, items, source } = req.body || {};
    if (!CONTENT_GAME_IDS.includes(gameId)) return res.status(400).json({ message: "Noma'lum o'yin" });
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ message: "Elementlar yo'q" });
    if (items.length > 500) return res.status(400).json({ message: "Bir martada ko'pi bilan 500 ta element" });

    const valid = [];
    const errors = [];
    items.forEach((it, i) => {
      const r = validateContentItem(gameId, it);
      if (r.ok) valid.push({ ...r.value, ...ownerFields(req), source: source === 'ai' ? 'ai' : 'import' });
      else errors.push({ index: i, message: r.message });
    });
    if (valid.length) await GameContent.insertMany(valid, { ordered: false });
    return res.status(valid.length ? 201 : 400).json({ inserted: valid.length, errors });
  } catch (error) {
    console.error('[GameContent] bulk error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// PUT /api/games/content-manage/:id — tahrirlash
export const updateContent = async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ message: "Noto'g'ri ID" });
    const doc = await GameContent.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Topilmadi' });
    if (!canEdit(req, doc)) return res.status(403).json({ message: "Bu elementni tahrirlash huquqingiz yo'q" });

    const r = validateContentItem(doc.gameId, { ...req.body, payload: req.body?.payload ?? doc.payload });
    if (!r.ok) return res.status(400).json({ message: r.message });
    const { gameId: _g, type: _t, ...changes } = r.value;
    Object.assign(doc, changes);
    doc.markModified('payload');
    await doc.save();
    return res.json({ ok: true });
  } catch (error) {
    console.error('[GameContent] update error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// DELETE /api/games/content-manage/:id
export const deleteContent = async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(400).json({ message: "Noto'g'ri ID" });
    const doc = await GameContent.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: 'Topilmadi' });
    if (!canEdit(req, doc)) return res.status(403).json({ message: "Bu elementni o'chirish huquqingiz yo'q" });
    await doc.deleteOne();
    return res.json({ ok: true });
  } catch (error) {
    console.error('[GameContent] delete error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};

// ─── POST /api/games/content-manage/ai-suggest — AI takliflari (bazaga YOZMAYDI) ──
const AI_FORMAT = {
  'global-trivia': '{"question":"...","correctAnswer":"...","options":["4 ta variant, to\'g\'ri javob ham ichida"],"category":"..."}',
  'english-words': '{"uzbek":"o\'zbekcha so\'z","english":"inglizcha tarjima","options":["3 ta noto\'g\'ri inglizcha variant"]}',
  'russian-words': '{"uzbek":"o\'zbekcha so\'z","russian":"ruscha tarjima","options":["3 ta noto\'g\'ri ruscha variant"]}',
  'match-master': '{"itemA":"tushuncha","itemB":"unga mos juftlik","category":"..."}',
  'spelling-bee': '{"word":"ENGLISH WORD","level":1}',
};
export const AI_GAME_IDS = Object.keys(AI_FORMAT);

export const aiSuggestContent = async (req, res) => {
  try {
    const { gameId } = req.body || {};
    if (!AI_GAME_IDS.includes(gameId)) {
      return res.status(400).json({ message: "Bu o'yin uchun AI takliflari hozircha mavjud emas" });
    }
    const topic = String(req.body.topic || '').trim().slice(0, 150);
    const subject = String(req.body.subject || GAME_CONTENT[gameId].defaultSubject).trim().slice(0, 100);
    const grade = clampInt(req.body.grade, 1, 11, null);
    const count = clampInt(req.body.count, 1, 20, 20);
    if (!topic) return res.status(400).json({ message: 'Mavzuni kiriting' });

    const prompt =
      `O'zbekiston maktabi${grade ? ` ${grade}-sinf` : ''} o'quvchilari uchun "${GAME_CONTENT[gameId].title}" o'yiniga ` +
      `${count} ta element tuz. Fan: ${subject}. Mavzu: ${topic}.\n` +
      `Har bir element shu JSON shaklida bo'lsin: ${AI_FORMAT[gameId]}\n` +
      `Faktlar aniq va sinf darajasiga mos bo'lsin, takrorlanmasin. ` +
      `Javob faqat JSON massiv bo'lsin: [{...}, ...] — hech qanday izoh yoki markdown yo'q.`;

    const result = await executeResilientTextGen({
      prompt,
      systemPrompt: "Sen tajribali o'qituvchisan va ta'limiy o'yinlar uchun aniq, xatosiz kontent tuzasan. Faqat yaroqli JSON qaytar.",
    });
    if (!result?.success) return res.status(503).json({ message: 'AI xizmati hozircha javob bermadi. Keyinroq urinib ko\'ring.' });

    const jsonText = String(result.text || '').replace(/```json|```/g, '').trim();
    const start = jsonText.indexOf('[');
    const end = jsonText.lastIndexOf(']');
    let parsed = [];
    try { parsed = JSON.parse(jsonText.slice(start, end + 1)); } catch { parsed = []; }

    // Faqat sxemadan o'tgan takliflar qaytariladi — o'qituvchi ularni ko'rib, tasdiqlaydi
    const suggestions = (Array.isArray(parsed) ? parsed : []).slice(0, count)
      .map(p => validateContentItem(gameId, { payload: p, subject, topic, grade }))
      .filter(r => r.ok)
      .map(r => ({ payload: r.value.payload, subject: r.value.subject, topic: r.value.topic, grade: r.value.grade, difficulty: r.value.difficulty }));

    if (!suggestions.length) return res.status(502).json({ message: "AI yaroqli takliflar qaytarmadi. Qayta urinib ko'ring." });
    return res.json({ suggestions });
  } catch (error) {
    console.error('[GameContent] ai-suggest error:', error);
    return res.status(500).json({ message: 'Server xatosi' });
  }
};
