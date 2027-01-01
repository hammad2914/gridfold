export type Language = 'ur' | 'en';

export interface Bus {
  id: string;
  from: string;
  to: string;
  date: string;
  departs: string;
  minutes: number;
  comfort: string;
  fare: number;
  seats: number;
  meal: boolean;
}

/** A word in both languages. */
type Word = Record<Language, string>;

const CITIES: (Word & { code: string; at: [x: number, y: number] })[] = [
  { code: 'LHE', ur: 'لاہور', en: 'Lahore', at: [1000, 620] },
  { code: 'KHI', ur: 'کراچی', en: 'Karachi', at: [420, -120] },
  { code: 'ISB', ur: 'اسلام آباد', en: 'Islamabad', at: [880, 880] },
  { code: 'PEW', ur: 'پشاور', en: 'Peshawar', at: [730, 910] },
  { code: 'MUX', ur: 'ملتان', en: 'Multan', at: [700, 490] },
  { code: 'UET', ur: 'کوئٹہ', en: 'Quetta', at: [300, 480] },
  { code: 'LYP', ur: 'فیصل آباد', en: 'Faisalabad', at: [880, 610] },
  { code: 'SKT', ur: 'سیالکوٹ', en: 'Sialkot', at: [1030, 740] },
  { code: 'BHV', ur: 'بہاولپور', en: 'Bahawalpur', at: [720, 400] },
];

const COMFORT: (Word & { price: number })[] = [
  { ur: 'عام', en: 'Standard', price: 1 },
  { ur: 'آرام دہ', en: 'Comfort', price: 1.35 },
  { ur: 'سلیپر', en: 'Sleeper', price: 1.8 },
];

export const cityNames = (language: Language) => CITIES.map((city) => city[language]);
export const comfortNames = (language: Language) => COMFORT.map((comfort) => comfort[language]);

/** The same buses every time, so that the server and the browser draw the same rows. */
export function makeBuses(language: Language): Bus[] {
  let seed = 7;
  const random = (below: number) => {
    seed = (seed * 16807) % 2147483647;
    return seed % below;
  };
  return Array.from({ length: 240 }, (_, i) => {
    const from = CITIES[random(CITIES.length)]!;
    const others = CITIES.filter((city) => city !== from);
    const to = others[random(others.length)]!;
    const comfort = COMFORT[random(COMFORT.length)]!;
    const distance = Math.hypot(from.at[0] - to.at[0], from.at[1] - to.at[1]) * 1.25;
    const day = 1 + Math.floor((i * 28) / 240);
    return {
      id: `${from.code}-${101 + i}`,
      from: from[language],
      to: to[language],
      date: `2027-03-${String(day).padStart(2, '0')}`,
      departs: `${String(5 + random(18)).padStart(2, '0')}:${['00', '15', '30', '45'][random(4)]}`,
      minutes: Math.round((distance / 75) * 12) * 5,
      comfort: comfort[language],
      fare: Math.round((distance * 6.5 * comfort.price) / 50) * 50,
      seats: random(38),
      meal: random(3) === 0,
    };
  });
}
