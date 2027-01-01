import { describe, expect, it, vi } from 'vitest';
import { GridStore, type ColDef, type GridOptions } from '../src';

interface Lesson {
  id: number;
  day: string | null;
  room: string | null;
  time: string;
  lesson: string;
  hours: number;
}

/** Rows 0-2 are Monday, 3-4 Tuesday, 5 Wednesday. The hall is used from Monday 11:00 to Tuesday 10:00. */
const lessons = (): Lesson[] => [
  { id: 1, day: 'Monday', room: 'Lab', time: '9:00', lesson: 'Maths', hours: 1 },
  { id: 2, day: 'Monday', room: 'Lab', time: '10:00', lesson: 'Art', hours: 1 },
  { id: 3, day: 'Monday', room: 'Hall', time: '11:00', lesson: 'Music', hours: 2 },
  { id: 4, day: 'Tuesday', room: 'Hall', time: '9:00', lesson: 'Science', hours: 2 },
  { id: 5, day: 'Tuesday', room: 'Hall', time: '10:00', lesson: 'Sport', hours: 2 },
  { id: 6, day: 'Wednesday', room: null, time: '9:00', lesson: 'History', hours: 1 },
];

const columns: ColDef<Lesson>[] = [
  { field: 'day', spanRows: true, editable: true },
  { field: 'time' },
  { field: 'lesson', editable: true },
  { field: 'room', spanRows: true, editable: true },
  { field: 'hours', spanRows: true, editable: true, cellDataType: 'number' },
];

const makeStore = (options: Partial<GridOptions<Lesson>> = {}) =>
  new GridStore<Lesson>({
    columnDefs: columns,
    rowData: lessons(),
    getRowId: ({ data }) => data.id,
    cellSelection: true,
    fillHandle: true,
    ...options,
  });

const span = (store: GridStore<Lesson>, row: number, colId: string) => {
  const { start, end } = store.getRowSpan(row, colId);
  return [start, end];
};
const values = (store: GridStore<Lesson>, field: keyof Lesson) => {
  const list: unknown[] = [];
  store.forEachNode((node) => list.push(node.data![field]));
  return list;
};
const select = (store: GridStore<Lesson>, startRow: number, startColId: string, endRow: number, endColId: string) =>
  store.setCellRanges([{ startRow, startColId, endRow, endColId }]);

describe('rows that share a cell', () => {
  it('joins equal values that follow each other, whichever row is asked about', () => {
    const store = makeStore();
    expect([0, 1, 2, 3, 4, 5].map((row) => span(store, row, 'day'))).toEqual([
      [0, 2], [0, 2], [0, 2], [3, 4], [3, 4], [5, 5],
    ]);
    expect([5, 4, 1, 0].map((row) => span(store, row, 'room'))).toEqual([[5, 5], [2, 4], [0, 1], [0, 1]]);
    expect(span(store, 1, 'lesson')).toEqual([1, 1]);
    expect(span(store, 99, 'day')).toEqual([99, 99]);
  });

  it('leaves blank values apart, and compares dates by their day and time', () => {
    const rowData = lessons().map((row) => ({ ...row, room: null, day: '' }));
    expect(span(makeStore({ rowData }), 0, 'room')).toEqual([0, 0]);
    expect(span(makeStore({ rowData }), 0, 'day')).toEqual([0, 0]);
    const store = makeStore({ columnDefs: [{ colId: 'd', valueGetter: () => new Date(2026, 0, 5), spanRows: true }] });
    expect(span(store, 3, 'd')).toEqual([0, 5]);
  });

  it('asks a function about each two rows', () => {
    const store = makeStore({
      columnDefs: [
        { field: 'day', spanRows: true },
        { field: 'room', spanRows: (p) => p.value === p.nextValue && p.data.day === p.nextData.day },
      ],
    });
    expect([0, 1, 2, 3, 4].map((row) => span(store, row, 'room'))).toEqual([[0, 1], [0, 1], [2, 2], [3, 4], [3, 4]]);
  });

  it('follows sorting, filtering, pages and edits', () => {
    const store = makeStore();
    store.setSortModel([{ colId: 'time', sort: 'asc' }]);
    expect(span(store, 0, 'day')).toEqual([0, 0]);
    store.setSortModel([]);
    store.setQuickFilter('monday');
    expect(span(store, 0, 'day')).toEqual([0, 2]);
    store.setQuickFilter('');
    store.setCellValue(store.getRowNode(2)!, 'day', 'Friday');
    expect(span(store, 0, 'day')).toEqual([0, 0]);

    const paged = makeStore({ pagination: true, pageSize: 2 });
    expect(span(paged, 0, 'day')).toEqual([0, 1]);
    paged.setPage(1);
    expect(span(paged, 0, 'day')).toEqual([0, 0]);
  });

  it('never crosses a group row or an open detail row', () => {
    const grouped = makeStore({ groupDefaultExpanded: -1 });
    grouped.setRowGroupColumns(['day']);
    // Monday, three lessons, Tuesday, two lessons...: the hall is on both sides of the row for Tuesday.
    expect(span(grouped, 3, 'room')).toEqual([3, 3]);
    expect(span(grouped, 5, 'room')).toEqual([5, 6]);

    const detailed = makeStore({ masterDetail: true });
    detailed.setDetailExpanded('2', true);
    expect(span(detailed, 0, 'day')).toEqual([0, 1]);
    expect(span(detailed, 3, 'day')).toEqual([3, 3]);
  });

  it('puts the detail button in a column where every row has its own cell', () => {
    expect(makeStore({ masterDetail: true }).getDetailToggleColumn()).toBe('time');
    const marked = makeStore({
      masterDetail: true,
      columnDefs: [{ field: 'day', spanRows: true, showDetailToggle: true }, { field: 'time' }],
    });
    expect(marked.getDetailToggleColumn()).toBe('day');
    expect(span(marked, 0, 'day')).toEqual([0, 0]);
  });

  it('looks through a long cell once', () => {
    const getter = vi.fn(() => 'same');
    const rowData = Array.from({ length: 20_000 }, (_, i) => ({ ...lessons()[0]!, id: i }));
    const store = makeStore({ rowData, columnDefs: [{ colId: 'x', valueGetter: getter, spanRows: true }] });
    for (let row = 9_000; row < 9_100; row++) expect(span(store, row, 'x')).toEqual([0, 19_999]);
    expect(getter.mock.calls.length).toBeLessThan(50_000);
  });
});

describe('moving over tall cells', () => {
  it('passes a tall cell in one step, and comes back to the row it left', () => {
    const store = makeStore();
    store.setFocusedCell(1, 'time');
    store.navigate('ArrowLeft');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 1, colId: 'day' });
    store.navigate('ArrowRight');
    expect(store.getFocusedCell()).toEqual({ rowIndex: 1, colId: 'time' });

    store.navigate('ArrowLeft');
    store.navigate('ArrowDown');
    expect(store.getFocusedCell()!.rowIndex).toBe(3);
    store.navigate('ArrowDown');
    expect(store.getFocusedCell()!.rowIndex).toBe(5);
    store.navigate('ArrowDown');
    expect(store.getFocusedCell()!.rowIndex).toBe(5);
    store.navigate('ArrowUp');
    expect(store.getFocusedCell()!.rowIndex).toBe(4);
    store.navigate('ArrowUp');
    expect(store.getFocusedCell()!.rowIndex).toBe(2);
    store.navigate('ArrowUp');
    expect(store.getFocusedCell()!.rowIndex).toBe(2);
  });

  it('visits each cell once with Tab, both ways', () => {
    const store = makeStore({ columnDefs: columns.slice(0, 2) });
    const visited: string[] = [];
    store.setFocusedCell(0, 'day');
    do {
      const { rowIndex, colId } = store.getFocusedCell()!;
      visited.push(`${colId}${rowIndex}`);
    } while (store.navigate('Tab'));
    expect(visited).toEqual(['day0', 'time0', 'time1', 'time2', 'day3', 'time3', 'time4', 'day5', 'time5']);
    const back: string[] = [];
    do {
      const { rowIndex, colId } = store.getFocusedCell()!;
      back.push(`${colId}${rowIndex}`);
    } while (store.navigate('Tab', { backwards: true }));
    expect(back).toEqual([...visited].reverse());
  });

  it('grows and shrinks a selection by whole cells', () => {
    const store = makeStore();
    const rows = () => {
      const b = store.getRangeBounds(store.getCellRanges()[0]!)!;
      return [b.top, b.bottom];
    };
    store.setFocusedCell(0, 'day');
    expect(rows()).toEqual([0, 2]);
    store.navigate('ArrowDown', { extend: true });
    expect(rows()).toEqual([0, 4]);
    store.navigate('ArrowDown', { extend: true });
    expect(rows()).toEqual([0, 5]);
    store.navigate('ArrowUp', { extend: true });
    expect(rows()).toEqual([0, 4]);
    store.navigate('ArrowUp', { extend: true });
    expect(rows()).toEqual([0, 2]);
    // From the lessons, the selection takes in the whole of Monday, and one more step takes in Tuesday.
    store.setFocusedCell(1, 'lesson');
    store.navigate('ArrowLeft', { extend: true });
    store.navigate('ArrowLeft', { extend: true });
    expect(rows()).toEqual([0, 2]);
    store.navigate('ArrowDown', { extend: true });
    expect(rows()).toEqual([0, 4]);
  });
});

describe('selecting tall cells', () => {
  it('takes in every tall cell a range touches, and the ones those touch', () => {
    const store = makeStore();
    select(store, 1, 'day', 1, 'time');
    expect(store.getRangeBounds(store.getCellRanges()[0]!)).toMatchObject({ top: 0, bottom: 2 });
    // Monday reaches the hall, and the hall reaches the end of Tuesday.
    select(store, 0, 'day', 0, 'room');
    expect(store.getRangeBounds(store.getCellRanges()[0]!)).toMatchObject({ top: 0, bottom: 4 });
    select(store, 0, 'time', 0, 'lesson');
    expect(store.getRangeBounds(store.getCellRanges()[0]!)).toMatchObject({ top: 0, bottom: 0 });
  });

  it('copies one tall cell as one value, and repeats it beside other cells', () => {
    const store = makeStore();
    store.setFocusedCell(1, 'day');
    expect(store.getRangesAsText()).toBe('Monday');
    select(store, 0, 'day', 0, 'time');
    expect(store.getRangesAsText()).toBe('Monday\t9:00\nMonday\t10:00\nMonday\t11:00');
    const plain = makeStore({ cellSelection: false });
    plain.setFocusedCell(1, 'day');
    expect(plain.getRangesAsText()).toBe('Monday');
  });

  it('adds up a shared number once', () => {
    const store = makeStore();
    select(store, 0, 'hours', 5, 'hours');
    expect(store.getRangeSummary()).toMatchObject({ cellCount: 3, sum: 4, min: 1, max: 2 });
  });

  it('exports the value of every row', () => {
    expect(makeStore().getDataAsCsv({ columnKeys: ['day'], skipHeader: true }).trim().split(/\r?\n/)).toEqual([
      'Monday', 'Monday', 'Monday', 'Tuesday', 'Tuesday', 'Wednesday',
    ]);
  });
});

describe('changing tall cells', () => {
  it('writes an edit to every row of the cell, as one step to undo', () => {
    const changed = vi.fn();
    const store = makeStore({ onCellValueChanged: changed });
    expect(store.startEditing(2, 'day')).toBe(true);
    expect(store.getEditingCell()!.rowId).toBe('1');
    store.setEditingValue('Friday');
    store.stopEditing();
    expect(values(store, 'day')).toEqual(['Friday', 'Friday', 'Friday', 'Tuesday', 'Tuesday', 'Wednesday']);
    expect(changed).toHaveBeenCalledTimes(3);
    store.undo();
    expect(values(store, 'day')).toEqual(lessons().map((row) => row.day));
    store.redo();
    expect(span(store, 1, 'day')).toEqual([0, 2]);
  });

  it('leaves the rows of the cell that cannot be edited', () => {
    const store = makeStore({ columnDefs: [{ field: 'day', spanRows: true, editable: (p) => p.data!.id !== 2 }] });
    store.startEditing(0, 'day');
    store.setEditingValue('Friday');
    store.stopEditing();
    expect(values(store, 'day').slice(0, 3)).toEqual(['Friday', 'Monday', 'Friday']);
  });

  it('still changes one row from code', () => {
    const store = makeStore();
    store.setCellValue(store.getRowNode(2)!, 'day', 'Friday');
    expect(values(store, 'day').slice(0, 3)).toEqual(['Monday', 'Friday', 'Monday']);
  });

  it('pastes over and empties the whole cell, with and without cell selection', () => {
    for (const cellSelection of [true, false]) {
      const store = makeStore({ cellSelection });
      store.setFocusedCell(1, 'day');
      store.pasteText('Friday');
      expect(values(store, 'day').slice(0, 4)).toEqual(['Friday', 'Friday', 'Friday', 'Tuesday']);
      store.clearRangeCells();
      expect(values(store, 'day').slice(0, 4)).toEqual([null, null, null, 'Tuesday']);
      store.undo();
      store.undo();
      expect(values(store, 'day')).toEqual(lessons().map((row) => row.day));
    }
  });

  it('empties every selected cell although emptying one takes its tall cell apart', () => {
    const store = makeStore();
    store.setCellRanges([
      { startRow: 0, startColId: 'room', endRow: 0, endColId: 'room' },
      { startRow: 2, startColId: 'room', endRow: 2, endColId: 'room' },
    ]);
    store.clearRangeCells();
    expect(values(store, 'room')).toEqual([null, null, null, null, null, null]);
  });

  it('keeps every row of an emptied cell selected, so the next paste reaches them all', () => {
    const store = makeStore();
    store.setFocusedCell(1, 'day');
    store.clearRangeCells();
    expect(span(store, 1, 'day')).toEqual([1, 1]);
    expect(store.getCellRanges()).toMatchObject([{ startRow: 0, endRow: 2 }]);
    store.pasteText('Friday');
    expect(span(store, 1, 'day')).toEqual([0, 2]);
  });

  it('pastes a block from the first row of a tall cell', () => {
    const store = makeStore();
    store.setFocusedCell(2, 'day');
    store.pasteText('A\nB\nC');
    expect(values(store, 'day')).toEqual(['A', 'B', 'C', 'Tuesday', 'Tuesday', 'Wednesday']);
  });

  it('fills over whole cells', () => {
    const store = makeStore();
    store.setFocusedCell(0, 'day');
    expect(store.getFillRange(1, 'day')).toBeNull();
    expect(store.getFillRange(3, 'day')).toMatchObject({ startRow: 3, endRow: 4 });
    store.fillRangeTo(3, 'day');
    expect(values(store, 'day')).toEqual(['Monday', 'Monday', 'Monday', 'Monday', 'Monday', 'Wednesday']);
    expect(span(store, 4, 'day')).toEqual([0, 4]);

    store.undo();
    store.setFocusedCell(5, 'day');
    store.fillRangeTo(4, 'day');
    expect(values(store, 'day').slice(2)).toEqual(['Monday', 'Wednesday', 'Wednesday', 'Wednesday']);
  });

  it('asks for a change of every row with readOnlyEdit', () => {
    const asked = vi.fn();
    const store = makeStore({ readOnlyEdit: true, onCellEditRequest: asked });
    store.startEditing(3, 'day');
    store.setEditingValue('Friday');
    store.stopEditing();
    expect(asked.mock.calls.map(([event]) => event.node.id)).toEqual(['4', '5']);
    expect(values(store, 'day')[3]).toBe('Tuesday');
  });
});
