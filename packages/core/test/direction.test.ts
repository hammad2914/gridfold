import { describe, expect, it } from 'vitest';
import { moveInCalendar, type ColDef } from '../src';
import { itemColumns, makeStore, type Item } from './fixtures';

const pinnedColumns: ColDef<Item>[] = [
  { field: 'name', width: 100 },
  { field: 'id', width: 50, pinned: 'left' },
  { field: 'country', width: 120, pinned: true },
  { field: 'stock', width: 80, pinned: 'right' },
  { field: 'price', width: 90 },
];

const order = (store: ReturnType<typeof makeStore>) => store.getDisplayedColumns().all.map((c) => c.colId);

describe('a grid from right to left', () => {
  it('reads the columns from the right, and keeps the sides a column names', () => {
    const ltr = makeStore({ columnDefs: pinnedColumns });
    expect(order(ltr)).toEqual(['id', 'country', 'name', 'price', 'stock']);

    const rtl = makeStore({ columnDefs: pinnedColumns, rtl: true });
    // `true` is the side the grid starts from, so the country goes to the right, before the stock.
    expect(order(rtl)).toEqual(['country', 'stock', 'name', 'price', 'id']);
    const displayed = rtl.getDisplayedColumns();
    expect(displayed.all.map((c) => c.index)).toEqual([0, 1, 2, 3, 4]);
    expect(displayed.right.map((c) => [c.colId, c.left])).toEqual([['country', 0], ['stock', 120]]);
    expect(displayed.left.map((c) => c.colId)).toEqual(['id']);
    expect(displayed.rightWidth).toBe(200);
  });

  it('can be turned around while it is in use', () => {
    const options = { columnDefs: pinnedColumns, rowSelection: { mode: 'multiple' } as const };
    const store = makeStore(options);
    const base = store.getOptions();
    store.setColumnPinned('price', 'left');
    store.setColumnWidth('name', 140);

    store.setOptions({ ...base, rtl: true });
    const turned = Object.fromEntries(store.getColumnState().map((s) => [s.colId, s.pinned]));
    // The checkboxes and the country follow the start of the grid. What the user pinned stays there.
    expect(turned).toMatchObject({ country: 'right', id: 'left', stock: 'right', price: 'left', name: null });
    expect(store.getDisplayedColumns().all[0]!.isSelection).toBe(true);
    expect(store.getColumn('name')!.width).toBe(140);

    store.setOptions({ ...base, rtl: false });
    expect(store.getColumn('country')!.pinned).toBe('left');
    expect(store.getDisplayedColumns().all[0]!.isSelection).toBe(true);
  });

  it('leaves a column alone that the user moved to the other side', () => {
    const store = makeStore({ columnDefs: pinnedColumns });
    store.setColumnPinned('country', null);
    store.setOptions({ ...store.getOptions(), rtl: true });
    expect(store.getColumn('country')!.pinned).toBeNull();
    store.resetColumnState();
    expect(store.getColumn('country')!.pinned).toBe('right');
  });

  it('moves the way an arrow key points', () => {
    const store = makeStore({ columnDefs: itemColumns, rtl: true });
    store.setFocusedCell(1, 'name');
    store.navigate('ArrowLeft');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 1, colId: 'country' });
    store.navigate('ArrowRight');
    store.navigate('ArrowRight');
    expect(store.getFocusedCell()!.colId).toBe('id');
    store.navigate('ArrowLeft', { toEdge: true });
    expect(store.getFocusedCell()!.colId).toBe('open');
    store.navigate('Home');
    expect(store.getFocusedCell()!.colId).toBe('id');
    store.navigate('Tab');
    expect(store.getFocusedCell()!.colId).toBe('name');
  });

  it('fills towards the side it is told', () => {
    const store = makeStore({ rtl: true, cellSelection: true, fillHandle: true });
    const values = () => [store.getValue('stock', store.getRows()[0]!), store.getValue('price', store.getRows()[0]!)];
    const select = () => {
      store.setFocusedCell(0, 'stock');
      store.extendRangeTo(0, 'price');
    };
    expect(values()).toEqual([120, 4.5]);
    // The stock comes first, so it is on the right of the price.
    select();
    store.fillSelection('left');
    expect(values()).toEqual([120, 120]);
    store.undo();
    select();
    store.fillSelection('right');
    expect(values()).toEqual([4.5, 4.5]);
  });

  it('turns the calendar too', () => {
    expect(moveInCalendar('days', '2027-03-10', 'ArrowLeft', { rtl: true })).toBe('2027-03-11');
    expect(moveInCalendar('days', '2027-03-10', 'ArrowRight', { rtl: true })).toBe('2027-03-09');
    expect(moveInCalendar('days', '2027-03-10', 'ArrowLeft')).toBe('2027-03-09');
  });
});
