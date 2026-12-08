/**
 * Formula Zanjiri o'yini uchun o'rnatilgan (zaxira) kontent.
 * O'yin avval kontentni serverdan (GameContent) oladi; server ishlamasa shu ro'yxat ishlatiladi.
 * Shu fayl `npm run seed:games` orqali bazaga ham yoziladi.
 */

export interface FormulaItem {
  id: string;
  title: string;
  category: 'Matematika' | 'Fizika' | 'Kimyo' | 'Mantiq';
  blocks: string[]; // Correct order of tokens
  hint: string;
}

export const FORMULA_DATABASE: FormulaItem[] = [
  {
    id: 'f1',
    title: 'Nyutonning II Qonuni',
    category: 'Fizika',
    blocks: ['F', '=', 'm', '·', 'a'],
    hint: 'Kuch = Massa × Tezlanish'
  },
  {
    id: 'f2',
    title: 'Eynshteyn Formulasi (Energiya)',
    category: 'Fizika',
    blocks: ['E', '=', 'm', '·', 'c²'],
    hint: 'Energiya = Massa × Yorug\'lik tezligi kvadrati'
  },
  {
    id: 'f3',
    title: 'Pifagor Teoremasi',
    category: 'Matematika',
    blocks: ['a²', '+', 'b²', '=', 'c²'],
    hint: 'Katetlar kvadratlari yig\'indisi gipotenuza kvadratiga teng'
  },
  {
    id: 'f4',
    title: 'Kvadrat Tenglama Diskriminanti',
    category: 'Matematika',
    blocks: ['D', '=', 'b²', '-', '4', '·', 'a', '·', 'c'],
    hint: 'Diskriminant formulasi'
  },
  {
    id: 'f5',
    title: 'Tezlik Formulasi',
    category: 'Fizika',
    blocks: ['S', '=', 'v', '·', 't'],
    hint: 'Masofa = Tezlik × Vaqt'
  },
  {
    id: 'f6',
    title: 'Om Qonuni (Tok kuchi)',
    category: 'Fizika',
    blocks: ['I', '=', 'U', '/', 'R'],
    hint: 'Tok kuchi = Kuchlanish / Qarshilik'
  },
  {
    id: 'f7',
    title: 'Zichlik Formulasi',
    category: 'Fizika',
    blocks: ['ρ', '=', 'm', '/', 'V'],
    hint: 'Zichlik = Massa / Hajm'
  },
  {
    id: 'f8',
    title: 'To\'g\'ri To\'rtburchak Yuzi',
    category: 'Matematika',
    blocks: ['S', '=', 'a', '·', 'b'],
    hint: 'Yuz = Bo\'y × En'
  },
  {
    id: 'f9',
    title: 'To\'g\'ri To\'rtburchak Perimetri',
    category: 'Matematika',
    blocks: ['P', '=', '2', '·', '(', 'a', '+', 'b', ')'],
    hint: 'Perimetr = 2 × (En + Bo\'y)'
  },
  {
    id: 'f10',
    title: 'Suvning Reaksiya Tenglamasi',
    category: 'Kimyo',
    blocks: ['2H₂', '+', 'O₂', '=', '2H₂O'],
    hint: 'Vodorod va kislorod reaksiyasidan suv hosil bo\'lishi'
  },
  {
    id: 'f11',
    title: 'Kinetik Energiya',
    category: 'Fizika',
    blocks: ['E_k', '=', '(', 'm', '·', 'v²', ')', '/', '2'],
    hint: 'Kinetik energiya formulasi'
  },
  {
    id: 'f12',
    title: 'Ideal Gaz Holat Tenglamasi',
    category: 'Fizika',
    blocks: ['P', '·', 'V', '=', 'n', '·', 'R', '·', 'T'],
    hint: 'Klapeyron-Mendeleyev tenglamasi'
  }
];
