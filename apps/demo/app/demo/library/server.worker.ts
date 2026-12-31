import { compileFilter, type SortItem } from '@gridfold/core';
import { BOOK_COUNT, LANGUAGES, SUBJECTS, type Book, type BookAnswer, type BookQuestion } from './books';

/*
 * Stands in for a server with a database. It runs in a thread of its own and holds all the books; the
 * page only ever gets the rows it asks for. On a real server a few lines of SQL do this work.
 */

const ADJECTIVES = 'Amber Autumn Borrowed Brave Bright Broken Clever Crooked Distant Early Empty Endless Faded First Floating Forgotten Gentle Golden Green Hidden Hollow Honest Last Little Long Lost Lucky Midnight Northern Old Open Paper Patient Quiet Restless Salt Second Silver Sleeping Small Southern Stone Summer Tall Unwritten Velvet Wandering White Wild Winter'.split(' ');
const NOUNS = 'Almanac Anchor Atlas Bakery Bell Bicycle Bridge Candle Clock Compass Creek Door Feather Ferry Forest Garden Harbour Hill Island Kitchen Lantern Letter Library Lighthouse Map Meadow Mirror Moon Mountain Orchard Owl Piano River Road Sail Snow Staircase Station Tide Umbrella Valley Village Violin Voyage Window'.split(' ');
const PLACES = ['', ' by the Sea', ' in the Rain', ' of Glass', ' of the North', ' of Two Rivers', ' on the Corner', ' under the Stars', ' without a Name', ' with No End'];
const FIRST_NAMES = 'Ada Amara Aroha Bruno Clara Daniel Elif Emeka Farah Felix Greta Hana Hugo Ines Ivo Jonas Kavya Kenji Lena Leo Lucia Mateo Maya Mina Nadia Noor Omar Oskar Petra Priya Rafael Rosa Samir Sofia Tariq Tomas Uma Vera Yara Zoe'.split(' ');
const LAST_NAMES = 'Abadi Adeyemi Andersson Baptiste Becker Castillo Costa Duarte Eriksen Farouk Fischer Garcia Haddad Hansen Ibrahim Ito Jansen Kaya Kowalski Larsen Lindqvist Malik Marino Mensah Moreau Nakamura Nair Novak Okafor Olsen Park Qureshi Rahman Rossi Sato Silva Tanaka Vargas Weber Yilmaz'.split(' ');

/** A column as a list of its different values, in order, and for each book the place of its value in that list. */
interface Column {
  values: (string | number)[];
  codes: Uint16Array;
}

/** The same "random" numbers on every visit. */
function makeRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeColumn(values: (string | number)[], pick: (random: () => number) => number, seed: number): Column {
  const random = makeRandom(seed);
  // The place of each value once the values are in order.
  const order = values.map((_, i) => i).sort((a, b) => (values[a]! < values[b]! ? -1 : 1));
  const place = new Uint16Array(values.length);
  order.forEach((from, to) => (place[from] = to));
  const codes = new Uint16Array(BOOK_COUNT);
  for (let i = 0; i < BOOK_COUNT; i++) codes[i] = place[Math.floor(pick(random) * values.length)]!;
  return { values: order.map((i) => values[i]!), codes };
}

const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const evenly = (random: () => number) => random();

const COLUMNS: Record<Exclude<keyof Book, 'id'>, Column> = {
  title: makeColumn(ADJECTIVES.flatMap((a) => NOUNS.flatMap((n) => PLACES.map((p) => `The ${a} ${n}${p}`))), evenly, 1),
  author: makeColumn(FIRST_NAMES.flatMap((first) => LAST_NAMES.map((last) => `${first} ${last}`)), evenly, 2),
  subject: makeColumn(SUBJECTS, evenly, 3),
  language: makeColumn(LANGUAGES, evenly, 4),
  // More new books than old ones, and a few that everyone borrows.
  year: makeColumn(numbers(1900, 2026), (random) => Math.sqrt(random()), 5),
  pages: makeColumn(numbers(48, 900), (random) => (random() + random()) / 2, 6),
  loans: makeColumn(numbers(0, 2400), (random) => random() ** 4, 7),
};
const isColumn = (colId: string): colId is keyof typeof COLUMNS => colId in COLUMNS;

/** The books that pass the filters, as their places in the catalogue. */
function filterBooks({ filterModel, quickFilterText }: BookQuestion): Uint32Array {
  // Each different value is tested once, and a book then only has to look up the answer.
  const tests: { codes: Uint16Array; passes: Uint8Array }[][] = [];
  for (const [colId, model] of Object.entries(filterModel)) {
    const test = compileFilter(model);
    if (!test || !isColumn(colId)) continue;
    const { values, codes } = COLUMNS[colId];
    tests.push([{ codes, passes: Uint8Array.from(values, (value) => (test(value) ? 1 : 0)) }]);
  }
  // Every word has to be in one column or another.
  for (const word of quickFilterText.toLowerCase().split(/\s+/).filter(Boolean)) {
    tests.push(
      Object.values(COLUMNS).map(({ values, codes }) => ({
        codes,
        passes: Uint8Array.from(values, (value) => (String(value).toLowerCase().includes(word) ? 1 : 0)),
      }))
    );
  }

  const found = new Uint32Array(BOOK_COUNT);
  let count = 0;
  books: for (let i = 0; i < BOOK_COUNT; i++) {
    for (const either of tests) {
      let passes = false;
      for (const test of either) {
        if (test.passes[test.codes[i]!]) {
          passes = true;
          break;
        }
      }
      if (!passes) continue books;
    }
    found[count++] = i;
  }
  return found.subarray(0, count);
}

function sortBooks(books: Uint32Array, sortModel: SortItem[]): Uint32Array {
  let sorted = books;
  // The least important column first: each later sort keeps the order of what it finds equal.
  for (const { colId, sort } of [...sortModel].reverse()) {
    if (!isColumn(colId)) continue;
    const { values, codes } = COLUMNS[colId];
    const keys = new Float64Array(sorted.length);
    for (let i = 0; i < sorted.length; i++) {
      const code = codes[sorted[i]!]!;
      keys[i] = (sort === 'asc' ? code : values.length - code) * BOOK_COUNT + i;
    }
    keys.sort();
    const from = sorted;
    sorted = Uint32Array.from(keys, (key) => from[key % BOOK_COUNT]!);
  }
  return sorted;
}

let last: { key: string; books: Uint32Array } | null = null;

function answer(question: BookQuestion): BookAnswer {
  const { startRow, endRow, sortModel, filterModel, quickFilterText } = question;
  const key = JSON.stringify([sortModel, filterModel, quickFilterText]);
  if (last?.key !== key) last = { key, books: sortBooks(filterBooks(question), sortModel) };
  const { books } = last;
  const rows = Array.from(books.subarray(startRow, endRow), (i) => {
    const book: Record<string, string | number> = { id: i + 1 };
    for (const [field, { values, codes }] of Object.entries(COLUMNS)) book[field] = values[codes[i]!]!;
    return book as unknown as Book;
  });
  return { rows, rowCount: books.length };
}

self.onmessage = (event: MessageEvent<{ id: number; question: BookQuestion }>) => {
  self.postMessage({ id: event.data.id, answer: answer(event.data.question) });
};
