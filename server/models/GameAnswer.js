import mongoose from 'mongoose';

/** Sinf kodi bilan kirgan o'quvchining har bir javobi (o'qituvchi hisoboti uchun) */
const gameAnswerSchema = new mongoose.Schema(
  {
    classId: { type: String, required: true, index: true },
    teacherId: { type: String, required: true, index: true },
    studentName: { type: String, required: true, trim: true, maxlength: 30 },
    // Bir o'quvchini katta-kichik harfdan qat'i nazar guruhlash uchun
    studentKey: { type: String, required: true },
    gameId: { type: String, required: true },
    contentId: { type: String, default: null },
    subject: { type: String, default: '', maxlength: 100 },
    topic: { type: String, default: '', maxlength: 150 },
    isCorrect: { type: Boolean, required: true },
    timeMs: { type: Number, default: null, min: 0, max: 600000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

gameAnswerSchema.index({ classId: 1, createdAt: -1 });
gameAnswerSchema.index({ classId: 1, studentKey: 1 });

export default mongoose.models.GameAnswer || mongoose.model('GameAnswer', gameAnswerSchema);
