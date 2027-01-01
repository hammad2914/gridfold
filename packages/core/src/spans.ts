/** The rows that share one cell of a column, the first and the last included. */
export interface RowSpan {
  start: number;
  end: number;
}

/**
 * Finds the rows that share a cell, asking only about the rows it is asked for. The rows of a tall cell
 * are looked through once and then remembered, so scrolling through a long one costs nothing.
 */
export class RowSpans {
  private readonly found = new Map<string, RowSpan[]>();

  /** `joined` tells whether a row shares its cell with the row after it. */
  constructor(
    private readonly rowCount: number,
    private readonly joined: (colId: string, rowIndex: number) => boolean
  ) {}

  at(colId: string, rowIndex: number): RowSpan {
    let spans = this.found.get(colId);
    if (!spans) this.found.set(colId, (spans = []));

    // The first span that ends at the row or after it, in a list kept in order.
    let lo = 0;
    let hi = spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (spans[mid]!.end < rowIndex) lo = mid + 1;
      else hi = mid;
    }
    const known = spans[lo];
    if (known && known.start <= rowIndex) return known;

    let start = rowIndex;
    let end = rowIndex;
    while (start > 0 && this.joined(colId, start - 1)) start--;
    while (end < this.rowCount - 1 && this.joined(colId, end)) end++;
    const span = { start, end };
    if (end > start) spans.splice(lo, 0, span);
    return span;
  }
}
