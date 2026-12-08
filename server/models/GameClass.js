import mongoose from 'mongoose';

/**
 * O'yinlar uchun sinf: o'qituvchi yaratadi, o'quvchilar 6 belgilik kod + ism bilan kiradi
 * (to'liq hisob shart emas).
 */
const gameClassSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    teacherId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export default mongoose.models.GameClass || mongoose.model('GameClass', gameClassSchema);
