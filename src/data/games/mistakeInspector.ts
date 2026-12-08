/**
 * Xato Detektivi (Mistake Inspector) o'yini uchun o'rnatilgan (zaxira) kontent.
 * O'yin avval kontentni serverdan (GameContent) oladi; server ishlamasa shu ro'yxat ishlatiladi.
 * Shu fayl `npm run seed:games` orqali bazaga ham yoziladi.
 */

export interface InspectorTask {
  id: string;
  title: string;
  category: 'Matematika' | 'Ona Tili' | 'Fizika' | 'Mantiq';
  steps: {
    stepIndex: number; // 0, 1, 2, 3
    text: string;
    isWrong: boolean;
    explanation?: string;
  }[];
  fixOptions: string[]; // 3 options for how to correct the mistake
  correctFixIndex: number;
}

export const INSPECTOR_DATABASE: InspectorTask[] = [
  {
    id: 'm1',
    title: 'Tenglamani yechish: 2x + 8 = 20',
    category: 'Matematika',
    steps: [
      { stepIndex: 0, text: 'Bosqich 1: 2x + 8 = 20', isWrong: false },
      { stepIndex: 1, text: 'Bosqich 2: 2x = 20 + 8', isWrong: true, explanation: '8 o\'ng tarafga o\'tayotganda ishorasi minus (-) bo\'lishi kerak edi!' },
      { stepIndex: 2, text: 'Bosqich 3: 2x = 28', isWrong: false },
      { stepIndex: 3, text: 'Bosqich 4: x = 14', isWrong: false }
    ],
    fixOptions: [
      '2x = 20 - 8 (x = 6)',
      '2x = 20 × 8 (x = 80)',
      '2x = 20 / 8 (x = 2.5)'
    ],
    correctFixIndex: 0
  },
  {
    id: 'm2',
    title: 'Imlo va Grammatika Tekshiruvi',
    category: 'Ona Tili',
    steps: [
      { stepIndex: 0, text: 'Qadam 1: Bugun maktabimizda katta tadbir bo\'lib o\'tdi.', isWrong: false },
      { stepIndex: 1, text: 'Qadam 2: Barcha o\'quvchilar xursandchilik bilan qatnashdi.', isWrong: false },
      { stepIndex: 2, text: 'Qadam 3: Muallimimiz bizga intilish va qunt haqida so' + "'" + 'zladi.', isWrong: false },
      { stepIndex: 3, text: 'Qadam 4: Barcha vazifalarni havoiy qilmasdan bajarish lozim.', isWrong: true, explanation: 'Havoiy emas, havoyi yoki mas\'uliyat bilan deb yozilishi kerak.' }
    ],
    fixOptions: [
      'Barcha vazifalarni sidqidildan bajarish lozim.',
      'Barcha vazifalarni havoiylik bilan bajardik.',
      'Barcha vazifalarni mas\'uliyatsiz bajarish lozim.'
    ],
    correctFixIndex: 0
  },
  {
    id: 'm3',
    title: 'Tezlik va Masofa Hisobi',
    category: 'Fizika',
    steps: [
      { stepIndex: 0, text: 'Bosqich 1: Mashina v = 60 km/h tezlik bilan t = 2 soat yurdi.', isWrong: false },
      { stepIndex: 1, text: 'Bosqich 2: S formulasi: S = v / t', isWrong: true, explanation: 'Masofa formulasi S = v · t ko\'paytirish bo\'ladi!' },
      { stepIndex: 2, text: 'Bosqich 3: S = 60 / 2', isWrong: false },
      { stepIndex: 3, text: 'Bosqich 4: S = 30 km', isWrong: false }
    ],
    fixOptions: [
      'S = v · t (S = 60 · 2 = 120 km)',
      'S = v + t (S = 60 + 2 = 62 km)',
      'S = t / v (S = 2 / 60 km)'
    ],
    correctFixIndex: 0
  },
  {
    id: 'm4',
    title: 'Kasrlarni qo\'shish: 1/3 + 1/6',
    category: 'Matematika',
    steps: [
      { stepIndex: 0, text: 'Bosqich 1: 1/3 va 1/6 kasrlarini qo\'shamiz.', isWrong: false },
      { stepIndex: 1, text: 'Bosqich 2: Umumiy maxraj 6 ga keltiramiz: 2/6 + 1/6', isWrong: false },
      { stepIndex: 2, text: 'Bosqich 3: Surat va maxrajni alohida qo\'shamiz: (2+1)/(6+6)', isWrong: true, explanation: 'Maxrajlar qo\'shilmaydi, o\'zgarishsiz qoladi (6)!' },
      { stepIndex: 3, text: 'Bosqich 4: Natija: 3/12 = 1/4', isWrong: false }
    ],
    fixOptions: [
      '(2+1)/6 = 3/6 = 1/2',
      '(2·1)/(6·6) = 2/36',
      '(2-1)/6 = 1/6'
    ],
    correctFixIndex: 0
  },
  {
    id: 'm5',
    title: 'Mantiqiy Ketma-ketlik: 2, 4, 8, 16, ?',
    category: 'Mantiq',
    steps: [
      { stepIndex: 0, text: 'Qadam 1: Ketma-ketlik: 2, 4, 8, 16', isWrong: false },
      { stepIndex: 1, text: 'Qadam 2: Har bir son 2 ga ko\'paytirib borilmoqda.', isWrong: false },
      { stepIndex: 2, text: 'Qadam 3: Navbatdagi son: 16 + 2 = 18', isWrong: true, explanation: '16 ni 2 ga qo\'shish emas, 2 ga ko\'paytirish kerak (16 · 2 = 32)!' },
      { stepIndex: 3, text: 'Qadam 4: Natija 18 deb olindi.', isWrong: false }
    ],
    fixOptions: [
      'Navbatdagi son: 16 · 2 = 32',
      'Navbatdagi son: 16 · 16 = 256',
      'Navbatdagi son: 16 - 2 = 14'
    ],
    correctFixIndex: 0
  }
];
