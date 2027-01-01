export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface Lesson {
  id: number;
  day: string;
  time: string;
  name: string;
  level: string;
  teacher: string;
  room: string;
  places: number;
  booked: number;
}

/** What is taught in each room, and by whom. A teacher keeps to one room, so nobody is in two at once. */
const ROOMS: { room: string; places: number; classes: [name: string, teacher: string][] }[] = [
  {
    room: 'Garden studio',
    places: 16,
    classes: [
      ['Morning yoga', 'Amara Lind'],
      ['Pilates', 'Amara Lind'],
      ['Tai chi', 'Theo Marsh'],
    ],
  },
  {
    room: 'Main hall',
    places: 30,
    classes: [
      ['Swing dance', 'Rosa Quill'],
      ['Table tennis', 'Ben Okoro'],
      ['Choir', 'Rosa Quill'],
    ],
  },
  {
    room: 'Workshop',
    places: 10,
    classes: [
      ['Pottery', 'Ines Falk'],
      ['Woodwork', 'Karl Dunn'],
      ['Bicycle repair', 'Karl Dunn'],
    ],
  },
  {
    room: 'Reading room',
    places: 14,
    classes: [
      ['Spanish', 'Lucia Reyes'],
      ['Creative writing', 'Owen Hart'],
      ['Chess', 'Owen Hart'],
    ],
  },
];

const TIMES = ['09:00', '10:30', '14:00', '17:30', '19:00'];
const LEVELS = ['Beginners', 'Everyone', 'Improvers'];

export const TEACHERS = [...new Set(ROOMS.flatMap(({ classes }) => classes.map(([, teacher]) => teacher)))].sort();

/** A week at a community centre: two to four classes at each time of the day. */
export function makeLessons(): Lesson[] {
  const lessons: Lesson[] = [];
  DAYS.forEach((day, d) => {
    TIMES.forEach((time, t) => {
      ROOMS.forEach(({ room, places, classes }, r) => {
        // Every room rests now and then, and never in the same pattern two days running.
        if ((d * 3 + t * 2 + r * 5) % 7 < 2) return;
        const [name, teacher] = classes[(d + t + r) % classes.length]!;
        const seed = d * 31 + t * 17 + r * 7;
        const booked = Math.min(places, Math.round((places * (45 + (seed % 60))) / 100));
        lessons.push({ id: lessons.length + 1, day, time, name, level: LEVELS[seed % 3]!, teacher, room, places, booked });
      });
    });
  });
  return lessons;
}
