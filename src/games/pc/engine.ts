/**
 * «Kompyuterni yig'ish» mantig'i (sahna va UI dan alohida, test qilinadi).
 * Har bir qism uchun ikki harakat: qismni tanish (4 ta nomdan) va uni ona platadagi to'g'ri uyaga o'rnatish.
 * Yig'ish tartibi haqiqiydek: protsessor, sovutgich, xotira, SSD, videokarta, quvvat bloki.
 */

export type SlotId = 'socket' | 'dimm' | 'm2' | 'pcie' | 'atx24';
export type PartId = 'cpu' | 'cooler' | 'ram' | 'ssd' | 'gpu' | 'psu';

export interface PartStep {
  id: PartId;
  name: string;
  slot: SlotId;
  /** O'rnatilgach ko'rsatiladigan qisqa ma'lumot */
  fact: string;
}

export const STEPS: PartStep[] = [
  { id: 'cpu', name: 'Protsessor (CPU)', slot: 'socket', fact: "Protsessor — kompyuterning «miyasi»: barcha hisob-kitoblarni bajaradi. Uni uyaga burchakdagi uchburchak belgisiga moslab qo'yiladi." },
  { id: 'cooler', name: 'Sovutgich (kuler)', slot: 'socket', fact: "Sovutgich protsessor ustiga o'rnatiladi va undan issiqlikni olib ketadi. Usiz protsessor bir necha soniyada qizib ketadi." },
  { id: 'ram', name: 'Operativ xotira (RAM)', slot: 'dimm', fact: "RAM — vaqtinchalik xotira: hozir ishlayotgan dasturlar shu yerda turadi. Kompyuter o'chsa, undagi ma'lumot o'chadi." },
  { id: 'ssd', name: 'SSD disk (M.2)', slot: 'm2', fact: "SSD — doimiy xotira: fayllar, dasturlar va operatsion tizim saqlanadi. Tok o'chsa ham ma'lumot yo'qolmaydi." },
  { id: 'gpu', name: 'Videokarta (GPU)', slot: 'pcie', fact: "Videokarta tasvirni hisoblab, monitorga chiqaradi. U eng uzun uya — PCI Express x16 ga o'rnatiladi." },
  { id: 'psu', name: "Quvvat bloki (blok pitaniya)", slot: 'atx24', fact: "Quvvat bloki rozetkadagi 220 V o'zgaruvchan tokni kompyuter uchun 12, 5 va 3,3 V o'zgarmas tokka aylantiradi." },
];

export const SLOT_NAMES: Record<SlotId, string> = {
  socket: 'Protsessor uyasi (socket)',
  dimm: 'Xotira uyalari (DIMM)',
  m2: 'M.2 uyasi',
  pcie: 'PCI Express x16 uyasi',
  atx24: '24 pinli quvvat ulagichi',
};

/** Tanish savolidagi chalg'ituvchi nomlar */
const DISTRACTORS = ['Qattiq disk (HDD)', 'Tarmoq kartasi', 'Ovoz kartasi', 'Ona plata', 'BIOS batareyasi', 'Wi-Fi moduli'];

/** Har bir birinchi urinishdagi to'g'ri harakat uchun ball (server/config/games.js: base 100, step 0) */
export const ACTION_POINTS = 100;
export const MAX_POINTS = STEPS.length * 2 * ACTION_POINTS;

export type Rng = () => number;
const shuffle = <T,>(arr: T[], rnd: Rng) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** To'g'ri nom va 3 ta boshqa: qisman boshqa qismlar, qisman chalg'ituvchilar */
export function nameOptions(step: PartStep, rnd: Rng = Math.random): string[] {
  const others = shuffle(STEPS.filter(s => s.id !== step.id).map(s => s.name), rnd).slice(0, 2);
  const extra = shuffle(DISTRACTORS, rnd).slice(0, 3 - others.length);
  return shuffle([step.name, ...others, ...extra], rnd);
}

export const starsFor = (mistakes: number) => (mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : mistakes <= 6 ? 1 : 0);
