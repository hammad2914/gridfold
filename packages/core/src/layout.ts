/**
 * Where each displayed row sits vertically. When every row has the same height nothing is stored;
 * otherwise the row tops are kept in one array and looked up by binary search.
 */
export class RowLayout {
  readonly count: number;
  readonly totalHeight: number;
  private readonly uniform: number;
  private readonly tops: Float64Array | null;

  private constructor(count: number, uniform: number, tops: Float64Array | null) {
    this.count = count;
    this.uniform = uniform;
    this.tops = tops;
    this.totalHeight = tops ? tops[count]! : count * uniform;
  }

  static uniform(count: number, rowHeight: number): RowLayout {
    return new RowLayout(count, rowHeight, null);
  }

  static variable(count: number, heightOf: (index: number) => number): RowLayout {
    const tops = new Float64Array(count + 1);
    let top = 0;
    for (let i = 0; i < count; i++) {
      tops[i] = top;
      top += heightOf(i);
    }
    tops[count] = top;
    return new RowLayout(count, 0, tops);
  }

  top(index: number): number {
    return this.tops ? this.tops[index]! : index * this.uniform;
  }

  height(index: number): number {
    return this.tops ? this.tops[index + 1]! - this.tops[index]! : this.uniform;
  }

  /** Index of the row at vertical offset `y`, clamped to the rows that exist. */
  indexAt(y: number): number {
    if (this.count === 0) return 0;
    if (y <= 0) return 0;
    if (y >= this.totalHeight) return this.count - 1;
    if (!this.tops) return Math.min(this.count - 1, Math.floor(y / this.uniform));
    let lo = 0;
    let hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.tops[mid]! <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
}
