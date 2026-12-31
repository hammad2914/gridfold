import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridOptions, LoadRowsRequest, LoadRowsResult } from '../src';
import { itemColumns, makeStore, type Item } from './fixtures';

type Answer = LoadRowsResult<Item>;

const TOTAL = 1_000;
const item = (id: number): Item => ({ id, name: `Item ${id}`, stock: id }) as Item;
const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => item(from + i));

/** A list of numbered items. `calls` holds every request, with ways to answer it by hand. */
function makeServer(total = TOTAL) {
  const calls: (LoadRowsRequest<Item> & {
    answer: (result?: Partial<Answer>) => Promise<void>;
    fail: () => Promise<void>;
  })[] = [];
  const loadRows = (request: LoadRowsRequest<Item>) =>
    new Promise<Answer>((resolve, reject) => {
      const settle = async (act: () => void) => {
        act();
        await vi.advanceTimersByTimeAsync(0);
      };
      calls.push({
        ...request,
        answer: (result) =>
          settle(() =>
            resolve({ rows: range(request.startRow, Math.min(request.endRow, total)), rowCount: total, ...result })
          ),
        fail: () => settle(() => reject(new Error('No connection'))),
      });
    });
  return { calls, loadRows };
}

function setUp(options: Partial<GridOptions<Item>> = {}, total = TOTAL) {
  const server = makeServer(total);
  const store = makeStore({
    rowData: undefined,
    getRowId: ({ data }) => data.id,
    loadRows: server.loadRows,
    ...options,
  });
  /** Shows some rows, and waits for the round of requests that follows. */
  const show = async (first: number, last: number) => {
    store.setVisibleRows(first, last);
    await vi.advanceTimersByTimeAsync(100);
  };
  const asked = () => server.calls.map((call) => call.startRow);
  return { store, show, asked, calls: server.calls };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('loading rows in parts', () => {
  it('asks for nothing until rows are shown, then for the block they are in', async () => {
    const { store, show, calls } = setUp();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toHaveLength(0);
    expect(store.getDisplayedRowAt(0)).toMatchObject({ kind: 'loading', data: undefined });
    expect(store.getLoadStatus()).toBe('loading');
    expect(store.isRowCountKnown()).toBe(false);

    await show(0, 20);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ startRow: 0, endRow: 100, sortModel: [], filterModel: {}, quickFilterText: '' });

    await calls[0]!.answer();
    expect(store.getDisplayedRowCount()).toBe(TOTAL);
    expect(store.getTotalRowCount()).toBe(TOTAL);
    expect(store.getDisplayedRowAt(7)).toMatchObject({ id: '7', kind: 'data', sourceIndex: 7 });
    expect(store.getValue('name', store.getDisplayedRowAt(7)!)).toBe('Item 7');
    expect(store.getDisplayedRowAt(100)!.kind).toBe('loading');
    expect(store.getDisplayedRowAt(TOTAL)).toBeNull();
    expect(store.getLoadStatus()).toBe('ready');
    expect(store.getRowLayout().totalHeight).toBe(TOTAL * 36);
  });

  it('loads the next block before it is reached', async () => {
    const { show, calls, asked } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    await show(30, 49);
    expect(asked()).toEqual([0]);
    await show(40, 60);
    expect(asked()).toEqual([0, 100]);
  });

  it('gives up on rows that were scrolled past, and asks again when they come back', async () => {
    const { store, show, calls, asked } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    await show(520, 540);
    expect(asked()).toEqual([0, 500, 400]);
    await show(820, 830);
    expect(calls[1]!.signal.aborted).toBe(true);
    expect(calls[3]!.startRow).toBe(800);
    // The late answer is not used.
    await calls[1]!.answer();
    expect(store.getDisplayedRowAt(520)!.kind).toBe('loading');
    await show(520, 530);
    expect(asked().filter((row) => row === 500)).toHaveLength(2);
  });

  it('does not ask for every row a fast scroll passes', async () => {
    const { store, show, calls } = setUp({}, 100_000);
    await show(0, 20);
    await calls[0]!.answer();
    const before = calls.length;
    for (let i = 1; i <= 50; i++) {
      store.setVisibleRows(i * 1_000 + 60, i * 1_000 + 80);
      await vi.advanceTimersByTimeAsync(2);
    }
    await vi.advanceTimersByTimeAsync(200);
    // 100 ms of scrolling is one round or two, of two blocks each, and the last one is where it ended.
    expect(calls.length - before).toBeLessThanOrEqual(6);
    expect(calls.slice(-2).map((call) => call.startRow).sort()).toEqual([50_000, 50_100]);
  });

  it('hands sorting and filtering to the server', async () => {
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    store.setSortModel([{ colId: 'name', sort: 'desc' }]);
    // The number of rows stays until the answer is here, so the scrollbar does not jump.
    expect(store.getDisplayedRowCount()).toBe(TOTAL);
    expect(store.getDisplayedRowAt(0)!.kind).toBe('loading');
    await show(0, 20);
    expect(calls[1]).toMatchObject({ startRow: 0, sortModel: [{ colId: 'name', sort: 'desc' }] });
    await calls[1]!.answer({ rows: range(0, 100).reverse() });
    // The rows are shown as they came.
    expect(store.getDisplayedRowAt(0)!.id).toBe('99');

    store.batch(() => {
      store.setColumnFilter('name', { filterType: 'text', type: 'contains', filter: 'item' } as never);
      store.setQuickFilter('  7 ');
    });
    await show(0, 20);
    expect(calls).toHaveLength(3);
    expect(calls[2]).toMatchObject({ quickFilterText: '7', filterModel: { name: { filter: 'item' } } });
    await calls[2]!.answer({ rows: [item(7)], rowCount: 1 });
    expect(store.getDisplayedRowCount()).toBe(1);
    expect(store.getFilteredRowCount()).toBe(1);
  });

  it('finds its way back from filters that nothing passes', async () => {
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    store.setQuickFilter('nothing');
    await show(0, 20);
    await calls[1]!.answer({ rows: [], rowCount: 0 });
    expect(store.getDisplayedRowCount()).toBe(0);
    store.setQuickFilter('');
    await show(0, 20);
    await calls[2]!.answer();
    expect(store.getDisplayedRowCount()).toBe(TOTAL);
  });

  it('works without a row count, adding rows until an answer falls short', async () => {
    const { store, show, calls } = setUp({}, 150);
    await show(0, 20);
    await calls[0]!.answer({ rowCount: undefined });
    expect(store.getDisplayedRowCount()).toBe(101);
    expect(store.isRowCountKnown()).toBe(false);
    await show(80, 100);
    expect(calls[1]!.startRow).toBe(100);
    await calls[1]!.answer({ rowCount: undefined });
    expect(store.getDisplayedRowCount()).toBe(150);
    expect(store.isRowCountKnown()).toBe(true);
    await show(130, 149);
    expect(calls).toHaveLength(2);
  });

  it('ends a list that stops exactly where a block does', async () => {
    const { store, show, calls } = setUp({}, 100);
    await show(80, 99);
    await calls[0]!.answer({ rowCount: undefined });
    await show(80, 100);
    await calls[1]!.answer({ rows: [], rowCount: undefined });
    expect(store.getDisplayedRowCount()).toBe(100);
    expect(store.getLoadStatus()).toBe('ready');
  });

  it('marks rows that could not be loaded, and tries again when told to', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.fail();
    expect(error).toHaveBeenCalledOnce();
    expect(store.getLoadStatus()).toBe('failed');
    expect(store.getDisplayedRowAt(0)).toMatchObject({ kind: 'loading', failed: true });
    await show(1, 21);
    expect(calls).toHaveLength(1);

    store.retryLoadRows();
    expect(store.getLoadStatus()).toBe('loading');
    await calls[1]!.answer();
    expect(store.getLoadStatus()).toBe('ready');
    expect(store.getDisplayedRowAt(0)!.id).toBe('0');
  });

  it('says what is wrong with an answer of the wrong length', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer({ rows: range(0, 50) });
    expect(String(error.mock.calls[0]![0])).toContain('should return 100 rows, not 50');
    expect(store.getLoadStatus()).toBe('failed');
  });

  it('takes an answer that is there at once, and an error thrown at once', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { store, show } = setUp({ loadRows: ({ startRow, endRow }) => ({ rows: range(startRow, endRow), rowCount: 500 }) });
    await show(0, 20);
    expect(store.getDisplayedRowCount()).toBe(500);

    const broken = setUp({
      loadRows: () => {
        throw new Error('Not set up');
      },
    });
    await broken.show(0, 20);
    expect(broken.store.getLoadStatus()).toBe('failed');
    expect(error).toHaveBeenCalledOnce();
  });

  it('keeps the old rows in view while it loads them again', async () => {
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    store.reloadRows();
    expect(calls[1]!.startRow).toBe(0);
    expect(store.getValue('name', store.getDisplayedRowAt(3)!)).toBe('Item 3');
    expect(store.getLoadStatus()).toBe('loading');
    await calls[1]!.answer({ rows: range(0, 100).map((row) => ({ ...row, name: 'New' })) });
    expect(store.getValue('name', store.getDisplayedRowAt(3)!)).toBe('New');
  });

  it('holds no more blocks than it is told to', async () => {
    const { store, show, calls } = setUp({ maxLoadedBlocks: 3 });
    for (const row of [50, 150, 250, 350, 450]) {
      await show(row - 1, row);
      for (const call of calls) await call.answer();
    }
    let loaded = 0;
    store.forEachNode(() => loaded++);
    expect(loaded).toBe(300);
    expect(store.getDisplayedRowAt(449)!.kind).toBe('data');
    expect(store.getDisplayedRowAt(10)!.kind).toBe('loading');
  });

  it('remembers selected rows after they are dropped or sorted away', async () => {
    const { store, show, calls } = setUp({ rowSelection: 'multiple', maxLoadedBlocks: 1 });
    await show(0, 20);
    await calls[0]!.answer();
    store.selectRowAt(5);
    await show(520, 530);
    for (const call of calls) await call.answer();
    expect(store.getDisplayedRowAt(5)!.kind).toBe('loading');
    expect(store.getSelectedRows()).toEqual([item(5)]);
    expect(store.getDataAsCsv({ onlySelected: true, columnKeys: ['name'] })).toContain('Item 5');
    store.setSortModel([{ colId: 'name', sort: 'desc' }]);
    expect(store.getSelectedIds()).toEqual(['5']);
    expect(store.getSelectedRows()).toEqual([item(5)]);
  });

  it('forgets the selection on a new order when rows have no ids', async () => {
    const onSelectionChanged = vi.fn();
    const { store, show, calls } = setUp({ rowSelection: 'multiple', getRowId: undefined, onSelectionChanged });
    await show(0, 20);
    await calls[0]!.answer();
    store.selectRowAt(5);
    store.setSortModel([{ colId: 'name', sort: 'desc' }]);
    expect(store.getSelectedIds()).toEqual([]);
    expect(onSelectionChanged).toHaveBeenLastCalledWith(expect.objectContaining({ selectedIds: [] }));
  });

  it('never takes the loaded rows for all of them', async () => {
    const { store, show, calls } = setUp({
      rowSelection: { mode: 'multiple' },
      cellSelection: true,
      totalRow: true,
    });
    await show(0, 20);
    await calls[0]!.answer();
    expect(store.getSelectionSettings()!.headerCheckbox).toBe(false);
    store.selectAll();
    expect(store.getSelectedIds()).toEqual([]);
    expect(store.getPinnedRows('bottom')).toEqual([]);
    expect(store.getSetFilterValues('name')).toEqual([]);
    store.setCellRanges([{ startRow: 90, endRow: 110, startColId: 'stock', endColId: 'stock' }]);
    expect(store.getRangeSummary()).toMatchObject({ cellCount: 21, numberCount: 0 });
    expect(store.getRangesAsText().split('\n')).toHaveLength(10);
    store.setCellRanges([{ startRow: 1, endRow: 3, startColId: 'stock', endColId: 'stock' }]);
    expect(store.getRangeSummary()).toMatchObject({ cellCount: 3, sum: 6 });
  });

  it('leaves rows that are not loaded alone', async () => {
    const { store, show, calls } = setUp({ rowSelection: 'multiple' });
    await show(0, 20);
    await calls[0]!.answer();
    const node = store.getDisplayedRowAt(300)!;
    expect(store.isCellEditable(node, 'stock')).toBe(false);
    expect(store.setCellValue(node, 'stock', 1)).toBe(false);
    expect(store.startEditing(300, 'stock')).toBe(false);
    store.selectRowAt(300);
    expect(store.getSelectedIds()).toEqual([]);
  });

  it('edits, undoes and updates the rows that are loaded', async () => {
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    const node = store.getDisplayedRowAt(2)!;
    expect(store.setCellValue(node, 'stock', 77)).toBe(true);
    expect(store.getValue('stock', node)).toBe(77);
    store.undo();
    expect(store.getValue('stock', node)).toBe(2);
    store.applyTransaction({ update: [{ ...item(2), stock: 9 }], add: [item(5_000)] });
    expect(store.getValue('stock', store.getDisplayedRowAt(2)!)).toBe(9);
    expect(store.getTotalRowCount()).toBe(TOTAL);
  });

  it('loads one page at a time', async () => {
    const { store, show, calls } = setUp({
      pagination: true,
      pageSize: 50,
      rowSelection: { mode: 'multiple', selectAll: 'page' },
    });
    await show(0, 49);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ startRow: 0, endRow: 50 });
    await calls[0]!.answer();
    expect(store.getPageCount()).toBe(20);
    expect(store.getPaginationRowCount()).toBe(TOTAL);

    store.setPage(3);
    await show(0, 49);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ startRow: 150, endRow: 200 });
    await calls[1]!.answer();
    expect(store.getDisplayedRowAt(0)!.id).toBe('150');
    expect(store.getRowIndex('151')).toBe(1);
    expect(store.getRowIndex('1')).toBe(-1);

    expect(store.getSelectionSettings()!.headerCheckbox).toBe(true);
    store.selectAll();
    expect(store.getSelectedIds()).toHaveLength(50);
    expect(store.getSelectAllState()).toBe('all');

    store.setPageSize(25);
    await show(0, 24);
    expect(calls[2]).toMatchObject({ startRow: 150, endRow: 175 });
  });

  it('does not group, nor keep a column for groups', async () => {
    const { store } = setUp({ columnDefs: itemColumns.map((c) => ({ ...c, rowGroup: c.field === 'name' })) as never });
    expect(store.getRowGroupColumns()).toEqual([]);
    expect(store.getDisplayedColumns().all.some((c) => c.isAutoGroup)).toBe(false);
    store.addRowGroupColumn('stock');
    expect(store.getRowGroupColumns()).toEqual([]);
  });

  it('starts over only when loading is turned on or off, not for a new function', async () => {
    const { store, show, calls } = setUp();
    await show(0, 20);
    await calls[0]!.answer();
    const second = makeServer(300);
    store.setOptions({ ...store.getOptions(), loadRows: second.loadRows });
    expect(store.getDisplayedRowAt(0)!.kind).toBe('data');
    await show(200, 220);
    expect(second.calls.length).toBeGreaterThan(0);

    store.setOptions({ ...store.getOptions(), loadRows: undefined, rowData: [item(1), item(2)] });
    expect(second.calls[0]!.signal.aborted).toBe(true);
    expect(store.getDisplayedRowCount()).toBe(2);
  });

  it('ends its requests when the view goes away', async () => {
    const { store, show, calls } = setUp();
    store.setVisibleRows(0, 20);
    store.stopLoading();
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(0);
    await show(0, 20);
    store.stopLoading();
    expect(calls[0]!.signal.aborted).toBe(true);
    await show(0, 20);
    expect(calls).toHaveLength(2);
  });

  it('stays quick and small with a list of many millions', async () => {
    const { store, show, calls } = setUp({}, 50_000_000);
    await show(0, 20);
    const start = performance.now();
    await calls[0]!.answer();
    store.setFocusedCell(0, 'name');
    store.navigate('ArrowDown', { toEdge: true });
    expect(store.getFocusedCell()!.rowIndex).toBe(49_999_999);
    expect(store.getDisplayedRowAt(49_999_999)!.kind).toBe('loading');
    expect(performance.now() - start).toBeLessThan(200);
  });
});
