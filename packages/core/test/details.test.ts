import { describe, expect, it } from 'vitest';
import { makeStore, shownIds } from './fixtures';

describe('master/detail', () => {
  it('puts a detail row straight under its master row', () => {
    const store = makeStore({ masterDetail: true });
    store.setDetailExpanded('2', true);

    const rows = store.getRows();
    expect(rows.map((node) => node.kind)).toEqual([
      'data',
      'data',
      'detail',
      'data',
      'data',
      'data',
      'data',
      'data',
      'data',
    ]);
    expect(rows[2]!.master).toBe(rows[1]);
    expect(rows[2]!.data).toBe(rows[1]!.data);

    store.setDetailExpanded('2', false);
    expect(store.getRows()).toHaveLength(8);
  });

  it('opens a detail only for rows that are masters', () => {
    const store = makeStore({ masterDetail: true, isRowMaster: (order) => order.open });
    store.setDetailExpanded('1', true); // open
    store.setDetailExpanded('2', true); // not open, so not a master
    expect(store.getRows().filter((node) => node.kind === 'detail')).toHaveLength(1);
  });

  it('keeps detail rows out of the page count, and with their master on its page', () => {
    const store = makeStore({ masterDetail: true, pagination: true, pageSize: 3 });
    store.setDetailExpanded('3', true);

    expect(store.getPaginationRowCount()).toBe(8);
    expect(store.getPageCount()).toBe(3);
    // The first page still holds three rows; the detail rides along with the third.
    expect(shownIds(store)).toEqual([1, 2, 3]);
    expect(store.getRows().map((node) => node.kind)).toEqual(['data', 'data', 'data', 'detail']);

    store.setPage(1);
    expect(shownIds(store)).toEqual([4, 5, 6]);
    expect(store.getRows().some((node) => node.kind === 'detail')).toBe(false);
  });

  it('takes the height of a detail row from getRowHeight, then from detailRowHeight', () => {
    const store = makeStore({
      masterDetail: true,
      rowHeight: 30,
      detailRowHeight: 200,
      getRowHeight: ({ node, data }) => (node.kind === 'detail' && data!.id === 1 ? 120 : undefined),
    });
    store.setDetailExpanded('1', true);
    store.setDetailExpanded('2', true);

    const layout = store.getRowLayout();
    // row 1, its detail, row 2, its detail, then six more rows
    expect(layout.height(0)).toBe(30);
    expect(layout.height(1)).toBe(120);
    expect(layout.height(2)).toBe(30);
    expect(layout.height(3)).toBe(200);
    expect(layout.totalHeight).toBe(8 * 30 + 120 + 200);
    expect(layout.top(4)).toBe(30 + 120 + 30 + 200);
  });
});
