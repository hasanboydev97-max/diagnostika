import mongoose from 'mongoose';

/**
 * O'yinlar kontenti (so'zlar, savollar, juftliklar, formulalar, davlatlar...).
 * `payload` — o'yinga xos maydonlar; har o'yin uchun shakli server/config/gameContent.js da tekshiriladi.
 *
 * Ko'rinish (visibility):
 *  - 'global'  — seed qilingan va admin qo'shgan kontent, barcha o'yinchilarga ko'rinadi;
 *  - 'teacher' — o'qituvchining o'z kontenti: o'zi va uning sinf kodi orqali kirgan o'quvchilar ko'radi.
 */
const gameContentSchema = new mongoose.Schema(
  {
    gameId: { type: String, required: true, trim: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['word', 'question', 'pair', 'term', 'formula', 'country'],
    },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    subject: { type: String, trim: true, default: '' },
    grade: { type: Number, min: 1, max: 11, default: null },
    topic: { type: String, trim: true, default: '' },
    difficulty: { type: Number, min: 1, max: 3, default: 2 },
    language: { type: String, trim: true, default: 'uz' },
    isActive: { type: Boolean, default: true },
    visibility: { type: String, enum: ['global', 'teacher'], default: 'teacher' },
    createdBy: { type: String, default: null, index: true },
    source: { type: String, enum: ['seed', 'manual', 'import', 'ai'], default: 'manual' },
    // Seed skripti qayta ishga tushganda takror yozmaslik uchun barqaror kalit
    seedKey: { type: String, default: undefined },
  },
  { timestamps: true },
);

gameContentSchema.index({ gameId: 1, isActive: 1, visibility: 1 });
gameContentSchema.index({ gameId: 1, subject: 1, grade: 1, topic: 1 });
gameContentSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

export default mongoose.models.GameContent || mongoose.model('GameContent', gameContentSchema);
