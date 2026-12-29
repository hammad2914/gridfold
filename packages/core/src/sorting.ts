import type { Comparator, RowNode, SortItem } from './types';
import { defaultComparator, isBlank } from './utils';

export interface SortColumn<TData = any> {
  item: SortItem;
  comparator: Comparator<TData> | undefined;
  getValue: (node: RowNode<TData>) => unknown;
}

type IndexComparator = (i: number, j: number) => number;

function buildComparator<TData>(nodes: RowNode<TData>[], column: SortColumn<TData>): IndexComparator {
  const n = nodes.length;
  const direction = column.item.sort === 'desc' ? -1 : 1;
  // Read every value once; getters can be slow and a sort compares each row many times.
  const values = new Array<unknown>(n);
  let allText = true;
  for (let i = 0; i < n; i++) {
    const value = column.getValue(nodes[i]!);
    values[i] = value;
    if (allText && !isBlank(value) && typeof value !== 'string') allText = false;
  }

  const custom = column.comparator;
  if (custom) {
    const descending = direction === -1;
    return (i, j) => direction * custom(values[i], values[j], nodes[i]!, nodes[j]!, descending);
  }

  if (allText) {
    // Plain text: compare lower-cased copies, which is far quicker than a locale compare.
    const keys = new Array<string | null>(n);
    for (let i = 0; i < n; i++) {
      const value = values[i];
      keys[i] = isBlank(value) ? null : (value as string).toLowerCase();
    }
    return (i, j) => {
      const a = keys[i] as string | null;
      const b = keys[j] as string | null;
      if (a === b) return 0;
      if (a === null) return -direction;
      if (b === null) return direction;
      return a < b ? -direction : direction;
    };
  }

  return (i, j) => direction * defaultComparator(values[i], values[j]);
}

/** Returns a new array, sorted by each column in turn. Rows that tie keep their order. */
export function sortNodes<TData>(nodes: RowNode<TData>[], columns: SortColumn<TData>[]): RowNode<TData>[] {
  if (columns.length === 0 || nodes.length < 2) return nodes;
  const comparators = columns.map((column) => buildComparator(nodes, column));
  const order = new Array<number>(nodes.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  order.sort((i, j) => {
    for (let k = 0; k < comparators.length; k++) {
      const result = comparators[k]!(i, j);
      if (result !== 0) return result;
    }
    return i - j;
  });
  const sorted = new Array<RowNode<TData>>(nodes.length);
  for (let i = 0; i < order.length; i++) sorted[i] = nodes[order[i]!]!;
  return sorted;
}
