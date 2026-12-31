import type { LoadRowsResult, RowId, RowNode } from './types';

/** Shortest time between two rounds of requests, so dragging the scrollbar does not ask for every row it passes. */
const LOAD_INTERVAL = 100;
/** Placeholders kept for rows that are not loaded. They are cheap to make again. */
const MAX_PLACEHOLDERS = 2_000;

interface Block<TData> {
  state: 'loading' | 'loaded' | 'failed';
  /** The block's rows. While it is loaded again, the rows it had. */
  nodes: RowNode<TData>[] | null;
  request: AbortController | null;
}

/** What the loader needs from the grid. */
export interface RowLoaderHost<TData> {
  load: (startRow: number, endRow: number, signal: AbortSignal) => PromiseLike<LoadRowsResult<TData>> | LoadRowsResult<TData>;
  idOf: (data: TData, index: number) => RowId;
  /** Rows to remember when their block is dropped, such as the selected ones. */
  keep: () => Iterable<RowId>;
  /** The row being edited. Its block is never dropped. */
  editing: () => RowId | null;
  maxBlocks: () => number;
  /** Something the grid shows has changed. */
  changed: () => void;
}

/**
 * Holds the part of a long list that has been fetched, in blocks of equal size, and fetches the
 * blocks around the rows in view. Every other row of the list is a placeholder, made when asked for.
 */
export class RowLoader<TData> {
  /** The whole list, loaded or not. A new array whenever anything in it changed. */
  rows: RowNode<TData>[] = [];
  /** The rows that are loaded, in order. */
  loaded: RowNode<TData>[] = [];
  /** The loaded rows, and the ones to remember, by id. */
  byId = new Map<RowId, RowNode<TData>>();

  private readonly blocks = new Map<number, Block<TData>>();
  private readonly placeholders = new Map<number, RowNode<TData>>();
  /** Rows in the list as far as is known, or null before the first answer. */
  private count: number | null = null;
  /** The list goes on after `count`: the answers have not said where it ends. */
  private endless = false;
  private view: { first: number; last: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastRound = -Infinity;

  constructor(
    private readonly host: RowLoaderHost<TData>,
    private blockSize: number,
    /** How far beyond the rows in view to load, in blocks. */
    private margin: number
  ) {
    this.rebuild();
  }

  /** Number of rows in the list, or null while it is not known. */
  get rowCount(): number | null {
    return this.endless ? null : this.count;
  }

  /** Number of rows known to exist. */
  get knownCount(): number {
    return this.count ?? 0;
  }

  /** How loading stands for the rows in view. */
  get status(): 'ready' | 'loading' | 'failed' {
    let status: 'ready' | 'loading' = this.count === null ? 'loading' : 'ready';
    for (const index of this.blocksIn(0)) {
      const block = this.blocks.get(index);
      if (block?.state === 'failed') return 'failed';
      if (block?.state !== 'loaded') status = 'loading';
    }
    return status;
  }

  /** Says which rows are in view, and loads the ones around them that are missing. */
  setView(first: number, last: number): void {
    if (this.view?.first !== first || this.view.last !== last) this.view = { first, last };
    this.schedule();
  }

  /** Drops every row and asks again, because the order or the filters changed. */
  reset(blockSize: number, margin: number): void {
    this.blockSize = blockSize;
    this.margin = margin;
    this.abortAll();
    this.blocks.clear();
    // The old number of rows stands in until the first answer, so the scrollbar does not jump. A list
    // whose end was not known starts at the top again.
    if (this.endless || this.count === 0) this.count = null;
    this.endless = false;
    this.rebuild();
    this.schedule();
  }

  /** Asks again for the rows in view, which stay on screen until the new ones are here. */
  reload(): void {
    this.abortAll();
    const near = this.blocksIn(this.margin);
    const old = new Map(this.blocks);
    this.blocks.clear();
    for (const index of near) this.start(index, old.get(index)?.nodes ?? null);
    this.lastRound = Date.now();
    this.announce();
  }

  /** Asks again for the blocks that failed. */
  retry(): void {
    for (const [index, block] of this.blocks) {
      if (block.state === 'failed') this.start(index, block.nodes);
    }
    this.announce();
  }

  /** Ends every request. Nothing is loaded until `setView` is called again. */
  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.view = null;
    this.abortAll();
    for (const [index, block] of this.blocks) if (block.state === 'loading') this.blocks.delete(index);
    this.rebuild();
  }

  /* ---------------- which blocks to load ---------------- */

  /** The blocks that hold the rows in view, and `margin` blocks' worth of rows on both sides. */
  private blocksIn(margin: number): number[] {
    if (!this.view) return [];
    const around = Math.floor(margin * this.blockSize);
    const first = Math.max(0, this.view.first - around);
    const last = Math.min(this.rows.length - 1, this.view.last + around);
    const indexes: number[] = [];
    for (let i = Math.floor(first / this.blockSize); i * this.blockSize <= last; i++) indexes.push(i);
    return indexes;
  }

  private schedule(): void {
    if (this.timer !== null || !this.view) return;
    // Always later, never now: several changes made at once lead to one round.
    const wait = Math.max(0, this.lastRound + LOAD_INTERVAL - Date.now());
    this.timer = setTimeout(() => {
      this.timer = null;
      this.loadMissing();
    }, wait);
  }

  private loadMissing(): void {
    const near = this.blocksIn(this.margin);
    let changed = false;
    for (const [index, block] of this.blocks) {
      // Out of view again before it arrived, or failed: asked for afresh if the user comes back.
      if (block.state === 'loaded' || near.includes(index)) continue;
      block.request?.abort();
      this.blocks.delete(index);
      changed = true;
    }
    // The rows in view first, and then the ones around them.
    for (const index of [...this.blocksIn(0), ...near]) {
      if (this.blocks.has(index)) continue;
      this.start(index, null);
      this.lastRound = Date.now();
      changed = true;
    }
    if (changed) this.announce();
  }

  private start(index: number, nodes: RowNode<TData>[] | null): void {
    const request = new AbortController();
    const block: Block<TData> = { state: 'loading', nodes, request };
    this.blocks.set(index, block);
    const startRow = index * this.blockSize;
    const endRow = startRow + this.blockSize;
    // The block is another one, or gone, when this answer is no longer wanted.
    const wanted = () => this.blocks.get(index) === block;
    new Promise<LoadRowsResult<TData>>((resolve) => resolve(this.host.load(startRow, endRow, request.signal)))
      .then((result) => {
        if (wanted()) this.receive(block, startRow, result);
      })
      .catch((error: unknown) => {
        if (!wanted()) return;
        block.state = 'failed';
        block.request = null;
        // The grid tells the user that rows are missing. This tells the developer why.
        console.error(error);
        this.announce();
      });
  }

  private receive(block: Block<TData>, startRow: number, { rows, rowCount }: LoadRowsResult<TData>): void {
    const end = rowCount ?? Infinity;
    const expected = Math.max(0, Math.min(this.blockSize, end - startRow));
    // Rows missing from an answer would show as loading for ever, so say what is wrong.
    if (rows.length > expected || (rows.length < expected && rowCount != null)) {
      throw new Error(
        `loadRows was asked for rows ${startRow} to ${startRow + this.blockSize}` +
          `${rowCount == null ? '' : ` of ${rowCount}`} and should return ${expected} rows, not ${rows.length}.`
      );
    }
    block.nodes = rows.map((data, i) => ({
      id: this.host.idOf(data, startRow + i),
      kind: 'data',
      data,
      sourceIndex: startRow + i,
      level: 0,
      parent: null,
    }));
    block.state = 'loaded';
    block.request = null;

    if (rowCount != null) {
      this.count = rowCount;
      this.endless = false;
    } else if (rows.length < this.blockSize) {
      this.count = startRow + rows.length;
      this.endless = false;
    } else if (this.count === null || this.endless || startRow + rows.length > this.count) {
      this.count = Math.max(this.count ?? 0, startRow + rows.length);
      this.endless = true;
    }
    if (!this.endless) {
      for (const index of this.blocks.keys()) {
        if (index > 0 && index * this.blockSize >= this.count!) this.drop(index);
      }
    }
    this.dropFarthest();
    this.announce();
    this.schedule();
  }

  /** Lets go of the blocks farthest from the view, when there are more than the grid should hold. */
  private dropFarthest(): void {
    const extra = this.blocks.size - Math.max(1, this.host.maxBlocks());
    if (extra <= 0) return;
    const near = this.blocksIn(this.margin);
    const middle = near.length > 0 ? (near[0]! + near[near.length - 1]!) / 2 : 0;
    const editing = this.host.editing();
    Array.from(this.blocks)
      .filter(([index, block]) => !near.includes(index) && !block.nodes?.some((node) => node.id === editing))
      .sort(([a], [b]) => Math.abs(b - middle) - Math.abs(a - middle))
      .slice(0, extra)
      .forEach(([index]) => this.drop(index));
  }

  private drop(index: number): void {
    this.blocks.get(index)?.request?.abort();
    this.blocks.delete(index);
  }

  private abortAll(): void {
    for (const block of this.blocks.values()) block.request?.abort();
  }

  /* ---------------- the list ---------------- */

  private announce(): void {
    this.rebuild();
    this.host.changed();
  }

  private rebuild(): void {
    const loaded: RowNode<TData>[] = [];
    for (const index of Array.from(this.blocks.keys()).sort((a, b) => a - b)) {
      const { nodes } = this.blocks.get(index)!;
      if (nodes) for (const node of nodes) loaded.push(node);
    }
    const byId = new Map<RowId, RowNode<TData>>();
    for (const id of this.host.keep()) {
      const node = this.byId.get(id);
      if (node) byId.set(id, node);
    }
    for (const node of loaded) byId.set(node.id, node);
    this.loaded = loaded;
    this.byId = byId;
    // One row more than is known, while there may be more: reaching it loads the next block.
    this.rows = this.listOf(this.count === null ? this.blockSize : this.count + (this.endless ? 1 : 0));
  }

  private rowAt(index: number): RowNode<TData> {
    const block = this.blocks.get(Math.floor(index / this.blockSize));
    const node = block?.nodes?.[index % this.blockSize];
    if (node) return node;
    const failed = block?.state === 'failed';
    let placeholder = this.placeholders.get(index);
    if (!placeholder || !!placeholder.failed !== failed) {
      if (this.placeholders.size >= MAX_PLACEHOLDERS) this.placeholders.clear();
      placeholder = { id: `loading:${index}`, kind: 'loading', data: undefined, sourceIndex: index, level: 0, parent: null };
      if (failed) placeholder.failed = true;
      this.placeholders.set(index, placeholder);
    }
    return placeholder;
  }

  /**
   * An array of every row, whose rows are looked up when they are read. The list may be of many
   * millions, and an object for each of them would fill the memory this class is there to save.
   */
  private listOf(length: number): RowNode<TData>[] {
    const empty: RowNode<TData>[] = [];
    empty.length = length;
    const indexOf = (key: string | symbol): number => {
      if (typeof key === 'symbol') return -1;
      const index = Number(key);
      return Number.isInteger(index) && index >= 0 && index < length ? index : -1;
    };
    return new Proxy(empty, {
      get: (target, key) => {
        const index = indexOf(key);
        return index === -1 ? Reflect.get(target, key) : this.rowAt(index);
      },
      has: (target, key) => indexOf(key) !== -1 || Reflect.has(target, key),
    });
  }
}
