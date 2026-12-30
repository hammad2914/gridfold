/** The places are real. The readings are not: they are made up here, and wander about as you watch. */
export interface Station {
  id: string;
  city: string;
  country: string;
  temperature: number;
  /** Kilometres an hour. */
  wind: number;
  /** Where the wind blows from, in degrees. */
  from: number;
  humidity: number;
  sky: Sky;
  /** The latest temperatures, the oldest first. */
  trend: number[];
  /** How often it has reported since the page opened. */
  reports: number;
}

export const SKIES = ['Clear', 'Cloudy', 'Fog', 'Rain', 'Snow'] as const;
export type Sky = (typeof SKIES)[number];

const PLACES: [city: string, country: string, usual: number][] = [
  ['Reykjavik', 'Iceland', 1], ['Oslo', 'Norway', -3], ['Helsinki', 'Finland', -4], ['Tallinn', 'Estonia', -2],
  ['Edinburgh', 'United Kingdom', 5], ['Dublin', 'Ireland', 7], ['Amsterdam', 'Netherlands', 5], ['Berlin', 'Germany', 2],
  ['Prague', 'Czechia', 0], ['Vienna', 'Austria', 2], ['Paris', 'France', 6], ['Lisbon', 'Portugal', 14],
  ['Madrid', 'Spain', 8], ['Rome', 'Italy', 11], ['Athens', 'Greece', 13], ['Istanbul', 'Turkey', 9],
  ['Cairo', 'Egypt', 19], ['Marrakesh', 'Morocco', 18], ['Dakar', 'Senegal', 25], ['Lagos', 'Nigeria', 31],
  ['Nairobi', 'Kenya', 24], ['Cape Town', 'South Africa', 25], ['Dubai', 'United Arab Emirates', 24], ['Karachi', 'Pakistan', 22],
  ['Mumbai', 'India', 29], ['Delhi', 'India', 17], ['Dhaka', 'Bangladesh', 23], ['Bangkok', 'Thailand', 31],
  ['Singapore', 'Singapore', 30], ['Jakarta', 'Indonesia', 30], ['Manila', 'Philippines', 29], ['Hanoi', 'Vietnam', 19],
  ['Seoul', 'South Korea', -1], ['Tokyo', 'Japan', 9], ['Sapporo', 'Japan', -3], ['Perth', 'Australia', 30],
  ['Melbourne', 'Australia', 23], ['Auckland', 'New Zealand', 21], ['Honolulu', 'United States', 26], ['Vancouver', 'Canada', 5],
  ['Montreal', 'Canada', -7], ['Chicago', 'United States', -2], ['Denver', 'United States', 3], ['New York', 'United States', 4],
  ['Mexico City', 'Mexico', 18], ['Havana', 'Cuba', 25], ['Bogota', 'Colombia', 17], ['Quito', 'Ecuador', 18],
  ['Lima', 'Peru', 23], ['Santiago', 'Chile', 28], ['Buenos Aires', 'Argentina', 29], ['Rio de Janeiro', 'Brazil', 31],
];

const TREND = 24;
const tenth = (value: number) => Math.round(value * 10) / 10;
const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

function skyFor(roll: number, temperature: number): Sky {
  if (roll < 0.4) return 'Clear';
  if (roll < 0.72) return 'Cloudy';
  if (roll < 0.8) return 'Fog';
  return temperature < 1 ? 'Snow' : 'Rain';
}

/** The first readings are the same on every visit, so the server and the browser draw the same page. */
export function makeStations(): Station[] {
  return PLACES.map(([city, country, usual], row) => {
    const noise = (n: number) => {
      const swing = Math.sin((row + 1) * 91.7 + n * 47.3) * 9973.31;
      return swing - Math.floor(swing);
    };
    const trend: number[] = [tenth(usual + noise(0) * 2 - 1)];
    while (trend.length < TREND) trend.push(tenth(trend.at(-1)! + (noise(trend.length) - 0.5) * 0.9));
    const temperature = trend.at(-1)!;
    return {
      id: city,
      city,
      country,
      temperature,
      wind: Math.round(3 + noise(40) * 34),
      from: Math.floor(noise(41) * 8) * 45,
      humidity: Math.round(35 + noise(42) * 60),
      sky: skyFor(noise(43), temperature),
      trend,
      reports: 0,
    };
  });
}

/** The next reading of a station, a little away from its last one. */
export function nextReading(station: Station): Station {
  const move = (size: number) => (Math.random() - 0.5) * 2 * size;
  // Never the same twice running, so every report can be seen.
  const step = tenth(move(0.7)) || 0.1;
  const temperature = tenth(station.temperature + step);
  return {
    ...station,
    temperature,
    wind: Math.round(between(0, station.wind + move(4), 70)),
    humidity: Math.round(between(15, station.humidity + move(3), 100)),
    sky: Math.random() < 0.06 ? skyFor(Math.random(), temperature) : station.sky,
    trend: [...station.trend.slice(1), temperature],
    reports: station.reports + 1,
  };
}
