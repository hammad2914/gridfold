import type { Comparator, RowNode, SortItem } from './types';
import { defaultComparator, isBlank } from './utils';

export interface SortColumn<TData = any> {
  item: SortItem;
  comparator: Comparator<TData> | undefined;
  getValue: (node: RowNode<TData>) => unknown;
}

/** Fewer rows than this and sorting them in pairs costs less than collecting them by key. */
const BUCKET_MIN_ROWS = 256;
/** More distinct keys than this, and comparing rows in pairs is the cheaper way to sort them. */
const BUCKET_MAX_KEYS = 4096;

interface ColumnPlan {
  /** Sign comparing two row positions without tie-break: -1, 0 or 1 (never NaN). */
  sign(a: number, b: number): number;
  /** True when two row positions tie on this column. */
  same(a: number, b: number): boolean;
  /**
   * Sorts `order[lo..hi]` by this column, breaking ties by row index so tied rows keep input order.
   * When `needRuns` is true, returns `[start, end, ...]` for each run of tied rows of length >= 2
   * (empty when nothing ties). Returns null when there is nothing more to do.
   */
  apply(order: number[], lo: number, hi: number, needRuns: boolean): number[] | null;
}

interface SortContext<TData> {
  nodes: RowNode<TData>[];
  columns: SortColumn<TData>[];
  plans: (ColumnPlan | undefined)[];
}

/** Plan for a column whose values are all text (compared lower-cased) or all numbers, with blanks. */
function buildKeyedPlan<K extends string | number>(keys: (K | null)[], direction: number): ColumnPlan {
  const sign =
    direction === 1
      ? (a: number, b: number): number => {
          const ka = keys[a]!;
          const kb = keys[b]!;
          if (ka === kb) return 0;
          if (ka === null) return -1;
          if (kb === null) return 1;
          return ka < kb ? -1 : 1;
        }
      : (a: number, b: number): number => {
          const ka = keys[a]!;
          const kb = keys[b]!;
          if (ka === kb) return 0;
          if (ka === null) return 1;
          if (kb === null) return -1;
          return ka < kb ? 1 : -1;
        };
  // Comparisons are written out inline: < and > never produce the NaN that Infinity - Infinity does.
  const cmpSort =
    direction === 1
      ? (a: number, b: number): number => {
          const ka = keys[a]!;
          const kb = keys[b]!;
          if (ka === kb) return a - b;
          if (ka === null) return -1;
          if (kb === null) return 1;
          return ka < kb ? -1 : 1;
        }
      : (a: number, b: number): number => {
          const ka = keys[a]!;
          const kb = keys[b]!;
          if (ka === kb) return a - b;
          if (ka === null) return 1;
          if (kb === null) return -1;
          return ka < kb ? 1 : -1;
        };

  return {
    sign,
    same: (a, b) => keys[a] === keys[b],
    apply(order, lo, hi, needRuns) {
      if (hi - lo >= BUCKET_MIN_ROWS) {
        const runs = collectRuns(order, lo, hi, keys, direction, (a, b) => (a < b ? -1 : 1), needRuns);
        if (runs) return runs;
      }
      const slice = order.slice(lo, hi);
      slice.sort(cmpSort);
      for (let i = lo; i < hi; i++) order[i] = slice[i - lo]!;
      if (!needRuns) return null;
      const runs: number[] = [];
      let start = lo;
      for (let i = lo + 1; i < hi; i++) {
        if (keys[order[i - 1]!] !== keys[order[i]!]) {
          if (i - start >= 2) runs.push(start, i);
          start = i;
        }
      }
      if (hi - start >= 2) runs.push(start, hi);
      return runs;
    },
  };
}

/**
 * Collects positions `lo..hi` of `order` into buckets by key and writes them back in key order.
 * Returns the run boundaries of the buckets (when `needRuns`), or null when there are too many keys.
 * Positions within each bucket keep their order in `order`, which is ascending row index.
 */
function collectRuns<K extends string | number>(
  order: number[],
  lo: number,
  hi: number,
  keys: (K | null)[],
  direction: number,
  compareKeys: (a: K, b: K) => number,
  needRuns: boolean
): number[] | null {
  const byKey = new Map<K, number[]>();
  let blanks: number[] | null = null;
  // Since the number of distinct keys only grows, a threshold on the whole run never cuts off a
  // low-cardinality column early, yet stops a high-cardinality run after a bounded amount of work.
  const keyLimit = Math.min(BUCKET_MAX_KEYS, Math.max(64, (hi - lo) >> 3));
  for (let i = lo; i < hi; i++) {
    const pos = order[i]!;
    const key = keys[pos]!;
    if (key === null) {
      (blanks ??= []).push(pos);
      continue;
    }
    let bucket = byKey.get(key);
    if (bucket === undefined) {
      if (byKey.size === keyLimit) return null;
      byKey.set(key, (bucket = []));
    }
    bucket.push(pos);
  }
  const found = Array.from(byKey.keys()).sort(compareKeys);
  if (direction === -1) found.reverse();
  const runs: number[] = [];
  let at = lo;
  // Blanks lead the way up and trail it on the way down.
  if (direction === 1 && blanks) {
    for (let i = 0; i < blanks.length; i++) order[at++] = blanks[i]!;
    if (needRuns && blanks.length >= 2) runs.push(at - blanks.length, at);
  }
  for (const key of found) {
    const bucket = byKey.get(key)!;
    for (let i = 0; i < bucket.length; i++) order[at++] = bucket[i]!;
    if (needRuns && bucket.length >= 2) runs.push(at - bucket.length, at);
  }
  if (direction === -1 && blanks) {
    for (let i = 0; i < blanks.length; i++) order[at++] = blanks[i]!;
    if (needRuns && blanks.length >= 2) runs.push(at - blanks.length, at);
  }
  return runs;
}

/** Builds the plan for a column, reading each row's value once. Called only when a run needs it. */
function buildPlan<TData>(nodes: RowNode<TData>[], column: SortColumn<TData>): ColumnPlan {
  const n = nodes.length;
  const direction = column.item.sort === 'desc' ? -1 : 1;
  const values = new Array<unknown>(n);
  let allText = true;
  let allNumbers = true;
  for (let i = 0; i < n; i++) {
    const value = column.getValue(nodes[i]!);
    values[i] = value;
    if (isBlank(value)) continue;
    if (allText && typeof value !== 'string') allText = false;
    if (allNumbers && typeof value !== 'number') allNumbers = false;
  }

  const custom = column.comparator;
  if (custom) {
    const descending = direction === -1;
    const sign = (a: number, b: number): number => {
      const r = direction * custom(values[a], values[b], nodes[a]!, nodes[b]!, descending);
      // NaN from a comparator is treated as a tie rather than poisoning Array#sort.
      return r < 0 ? -1 : r > 0 ? 1 : 0;
    };
    return {
      sign,
      same: (a, b) => sign(a, b) === 0,
      apply(order, lo, hi, needRuns) {
        const slice = order.slice(lo, hi);
        slice.sort((a, b) => sign(a, b) || a - b);
        for (let i = lo; i < hi; i++) order[i] = slice[i - lo]!;
        if (!needRuns) return null;
        const runs: number[] = [];
        let start = lo;
        for (let i = lo + 1; i < hi; i++) {
          if (sign(order[i - 1]!, order[i]!) !== 0) {
            if (i - start >= 2) runs.push(start, i);
            start = i;
          }
        }
        if (hi - start >= 2) runs.push(start, hi);
        return runs;
      },
    };
  }

  if (allText) {
    const keys = new Array<string | null>(n);
    for (let i = 0; i < n; i++) {
      const value = values[i];
      keys[i] = isBlank(value) ? null : (value as string).toLowerCase();
    }
    return buildKeyedPlan<string>(keys, direction);
  }
  if (allNumbers) {
    const keys = new Array<number | null>(n);
    for (let i = 0; i < n; i++) {
      const value = values[i];
      keys[i] = isBlank(value) ? null : (value as number);
    }
    return buildKeyedPlan<number>(keys, direction);
  }

  const sign = (a: number, b: number): number => {
    const r = direction * defaultComparator(values[a], values[b]);
    return r < 0 ? -1 : r > 0 ? 1 : 0;
  };
  return {
    sign,
    same: (a, b) => sign(a, b) === 0,
    apply(order, lo, hi, needRuns) {
      const slice = order.slice(lo, hi);
      slice.sort((a, b) => sign(a, b) || a - b);
      for (let i = lo; i < hi; i++) order[i] = slice[i - lo]!;
      if (!needRuns) return null;
      const runs: number[] = [];
      let start = lo;
      for (let i = lo + 1; i < hi; i++) {
        if (sign(order[i - 1]!, order[i]!) !== 0) {
          if (i - start >= 2) runs.push(start, i);
          start = i;
        }
      }
      if (hi - start >= 2) runs.push(start, hi);
      return runs;
    },
  };
}

function getPlan<TData>(ctx: SortContext<TData>, depth: number): ColumnPlan {
  let plan = ctx.plans[depth];
  if (!plan) ctx.plans[depth] = plan = buildPlan(ctx.nodes, ctx.columns[depth]!);
  return plan;
}

/**
 * Sorts `order[lo..hi]` by columns `depth..end`. Only runs of rows that tie on the columns before
 * `depth` reach a deeper column, so a high-cardinality leading column never pays for the rest.
 */
function sortDepth<TData>(ctx: SortContext<TData>, depth: number, order: number[], lo: number, hi: number): void {
  const len = hi - lo;
  if (len < 2) return;
  if (len === 2) {
    const a = order[lo]!;
    const b = order[lo + 1]!;
    for (let d = depth; d < ctx.columns.length; d++) {
      const s = getPlan(ctx, d).sign(a, b);
      if (s < 0) break;
      if (s > 0) {
        order[lo] = b;
        order[lo + 1] = a;
        break;
      }
    }
    return;
  }
  const last = depth === ctx.columns.length - 1;
  const bounds = getPlan(ctx, depth).apply(order, lo, hi, !last);
  if (last || !bounds) return;
  const next = depth + 1;
  for (let i = 0; i < bounds.length; i += 2) {
    sortDepth(ctx, next, order, bounds[i]!, bounds[i + 1]!);
  }
}

/**
 * Returns a new array, sorted by each column in turn. Rows that tie on every column keep their order.
 *
 * The rows are sorted by the first column, then only runs of rows that tie on it are sorted by the
 * next, and so on. Later columns are only read and compared where earlier columns cannot separate
 * rows. Numbers are compared with < and >, so Infinity ties with Infinity instead of skipping on.
 */
export function sortNodes<TData>(nodes: RowNode<TData>[], columns: SortColumn<TData>[]): RowNode<TData>[] {
  if (columns.length === 0 || nodes.length < 2) return nodes;
  const n = nodes.length;
  const order = new Array<number>(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const ctx: SortContext<TData> = { nodes, columns, plans: new Array<ColumnPlan | undefined>(columns.length) };
  sortDepth(ctx, 0, order, 0, n);
  const sorted = new Array<RowNode<TData>>(n);
  for (let i = 0; i < n; i++) sorted[i] = nodes[order[i]!]!;
  return sorted;
}
