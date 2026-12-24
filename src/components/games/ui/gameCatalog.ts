/**
 * O'yinlar katalogi — yagona manba: nomi, qisqa tavsifi, ikonkasi va rangi.
 * O'yinlar ro'yxati, sarguzasht xaritasi, o'yin sarlavhalari, kontent muharriri va hisobotlar shundan foydalanadi,
 * shuning uchun hamma joyda bir xil nom va bir xil ikonka ko'rinadi (emoji o'rniga chiziqli ikonkalar).
 */
import {
  Flag, AudioLines, Earth, Grid3x3, Calculator, FlaskConical, SearchCheck, Layers, Zap, BookOpenText,
  Languages, Puzzle, Goal, MapPin, Cpu, MoveHorizontal, Store, Sprout, type LucideIcon,
} from 'lucide-react';

export type GameCategory = 'math' | 'logic' | 'languages';

export interface GameMeta {
  id: string;
  route: string;
  title: string;
  /** Ro'yxat kartasi va xaritadagi qisqa tavsif */
  tagline: string;
  /** Fan/yo'nalish yorlig'i */
  tag: string;
  category: GameCategory;
  icon: LucideIcon;
  /** Ikonka plitkasi gradienti (Tailwind) */
  gradient: string;
  /** Matn/aksent rangi (Tailwind) */
  accent: string;
}

/** Kategoriya bo'yicha yagona palitra — barcha o'yinlar bir oilaga o'xshab ko'rinadi */
export const CATEGORY_STYLE: Record<GameCategory, { label: string; gradient: string; accent: string; soft: string }> = {
  math: { label: 'Matematika', gradient: 'from-indigo-500 via-indigo-600 to-violet-700', accent: 'text-indigo-600', soft: 'bg-indigo-50 text-indigo-700 border-indigo-100' },
  logic: { label: 'Mantiq va bilim', gradient: 'from-amber-400 via-orange-500 to-rose-500', accent: 'text-orange-600', soft: 'bg-amber-50 text-amber-800 border-amber-100' },
  languages: { label: 'Tillar', gradient: 'from-emerald-400 via-teal-500 to-cyan-600', accent: 'text-teal-600', soft: 'bg-emerald-50 text-emerald-800 border-emerald-100' },
};

const g = (meta: Omit<GameMeta, 'gradient' | 'accent'>): GameMeta => ({
  ...meta,
  gradient: CATEGORY_STYLE[meta.category].gradient,
  accent: CATEGORY_STYLE[meta.category].accent,
});

export const GAMES: GameMeta[] = [
  g({ id: 'flag-quiz', route: '/games/flag-quiz', title: 'Bayroqlar va poytaxtlar', tag: 'Geografiya', category: 'logic', icon: Flag,
    tagline: "195 ta davlatning bayrog'i va poytaxtini toping" }),
  g({ id: 'global-trivia', route: '/games/global-trivia', title: 'Bilimlar bellashuvi', tag: 'Umumiy bilim', category: 'logic', icon: Earth,
    tagline: 'Fan, tabiat, IT, tarix va geografiya savollari' }),
  g({ id: 'spelling-bee', route: '/games/spelling-bee', title: 'Spelling Bee', tag: 'Ingliz tili', category: 'languages', icon: AudioLines,
    tagline: "Talaffuzni tinglang va so'zni harfma-harf yozing" }),
  g({ id: 'english-words', route: '/games/english-words', title: 'English Words', tag: 'Ingliz tili', category: 'languages', icon: BookOpenText,
    tagline: "O'zbekcha so'zning inglizcha tarjimasini tez toping" }),
  g({ id: 'russian-words', route: '/games/russian-words', title: "Rus so'zlari", tag: 'Rus tili', category: 'languages', icon: Languages,
    tagline: "O'zbekcha so'zning ruscha tarjimasini tez toping" }),
  g({ id: 'math-ninja', route: '/games/math-ninja', title: 'Math Ninja', tag: 'Matematika', category: 'math', icon: Calculator,
    tagline: 'Tezkor hisob: vaqt tugashidan oldin yeching' }),
  g({ id: 'formula-chain', route: '/games/formula-chain', title: 'Formula zanjiri', tag: 'Matematika va fizika', category: 'math', icon: FlaskConical,
    tagline: "Formulani bloklardan to'g'ri tartibda yig'ing" }),
  g({ id: 'mistake-inspector', route: '/games/mistake-inspector', title: 'Xato detektivi', tag: 'Mantiq va tahlil', category: 'math', icon: SearchCheck,
    tagline: "Yechimdagi xato qadamni toping va tuzating" }),
  g({ id: 'match-master', route: '/games/match-master', title: 'Juftliklar ustasi', tag: 'Xotira', category: 'logic', icon: Layers,
    tagline: 'Kartalarni ochib, mos juftliklarni toping' }),
  g({ id: 'word-blast', route: '/games/word-blast', title: 'Tezkor atamalar', tag: 'Reaksiya', category: 'logic', icon: Zap,
    tagline: "Atamani to'g'ri guruhga tez yuboring" }),
  g({ id: 'shashka', route: '/games/shashka', title: 'Shashka', tag: 'Mantiqiy o\'yin', category: 'logic', icon: Grid3x3,
    tagline: "Sun'iy intellektga qarshi shashka o'ynang" }),
  g({ id: 'chess-puzzle', route: '/games/chess-puzzle', title: 'Kunlik shaxmat masalasi', tag: 'Shaxmat', category: 'logic', icon: Puzzle,
    tagline: 'Kunlik masala va 35 ta mat masalasi' }),
  g({ id: 'penalty', route: '/games/penalty', title: 'Penalti', tag: '3D futbol', category: 'logic', icon: Goal,
    tagline: "To'g'ri javob turgan burchakka zarba bering" }),
  g({ id: 'globe-pin', route: '/games/globe-pin', title: 'Globusda toping', tag: '3D geografiya', category: 'logic', icon: MapPin,
    tagline: 'Shahar va tabiat obyektini globusda pin bilan belgilang' }),
  g({ id: 'pc-build', route: '/games/pc-build', title: "Kompyuterni yig'ish", tag: '3D informatika', category: 'logic', icon: Cpu,
    tagline: "Qismlarni taning va ona plataga o'rnating" }),
  g({ id: 'arqon-tortish', route: '/games/arqon-tortish', title: 'Arqon tortish', tag: '3D matematika', category: 'math', icon: MoveHorizontal,
    tagline: 'Misolni raqibdan tez yeching va arqonni torting' }),
  g({ id: 'dokoncha', route: '/games/dokoncha', title: "Do'koncha", tag: '3D matematika', category: 'math', icon: Store,
    tagline: "Sotuvchi bo'ling: narxlarni qo'shing va qaytim bering" }),
  g({ id: 'bogbon', route: '/games/bogbon', title: "Bog'bon", tag: '3D biologiya', category: 'logic', icon: Sprout,
    tagline: "Urug' eking, suv va soya bering, bog'ni gullating" }),
];

export const GAME_BY_ID: Record<string, GameMeta> = Object.fromEntries(GAMES.map(x => [x.id, x]));
export const gameMeta = (id: string): GameMeta | undefined => GAME_BY_ID[id];
