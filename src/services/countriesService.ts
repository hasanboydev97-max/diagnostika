// ── Bayroqlar va Poytaxtlar o'yini uchun davlatlar ────────────────────────────
// Kontent avval serverdan (GameContent, 195 davlat + o'qituvchilar qo'shganlari) olinadi;
// server ishlamasa — src/data/games/countries.ts dagi o'rnatilgan ro'yxat.
import { COUNTRIES, type CountryRecord } from '../data/games/countries';
import { fetchGameContent } from '../hooks/useGameContent';

export interface CountryQuizItem {
  id: string;
  name: string;
  capital: string;
  flagSvg: string;
  region: string;
  options: string[];
}

const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);

/**
 * @param count       nechta savol
 * @param maxDifficulty 1 — faqat taniqli davlatlar, 2 — taniqli va o'rtacha, 3 — barchasi
 */
export async function fetchCountriesQuizData(count: number = 10, maxDifficulty: 1 | 2 | 3 = 3): Promise<CountryQuizItem[]> {
  const localPool = COUNTRIES.filter(c => c.difficulty <= maxDifficulty);

  // Serverdan: 1-darajada faqat taniqli davlatlar so'raladi, aks holda hammasidan tanlanib filtrlanadi
  const server = await fetchGameContent<CountryRecord & { _meta?: { difficulty?: number } }>('flag-quiz', {
    limit: maxDifficulty === 1 ? Math.max(count, 30) : 200,
    ...(maxDifficulty === 1 ? { difficulty: 1 } : {}),
  });
  const serverPool = server
    ?.filter(c => (c._meta?.difficulty ?? 2) <= maxDifficulty && /^[a-z]{2}$/.test(c.code))
    .map(c => ({ name: c.name, capital: c.capital, code: c.code, region: c.region, difficulty: (c._meta?.difficulty ?? 2) as 1 | 2 | 3 }));

  const pool = serverPool && serverPool.length >= count ? serverPool : localPool;
  const selected = shuffle(pool).slice(0, Math.min(count, pool.length));

  // Noto'g'ri variantlar uchun poytaxtlar — imkon qadar shu mintaqadan (qiyinroq va mantiqliroq)
  const allCapitals = [...new Set([...pool, ...COUNTRIES].map(c => c.capital))];

  return selected.map((item, idx) => {
    const sameRegion = shuffle(COUNTRIES.filter(c => c.region === item.region && c.capital !== item.capital).map(c => c.capital));
    const others = shuffle(allCapitals.filter(c => c !== item.capital && !sameRegion.includes(c)));
    const wrong = [...sameRegion.slice(0, 2), ...others].filter((c, i, a) => a.indexOf(c) === i).slice(0, 3);

    return {
      id: `cnt_${item.code}_${idx}_${Date.now()}`,
      name: item.name,
      capital: item.capital,
      flagSvg: `https://flagcdn.com/${item.code}.svg`,
      region: item.region,
      options: shuffle([item.capital, ...wrong]),
    };
  });
}
