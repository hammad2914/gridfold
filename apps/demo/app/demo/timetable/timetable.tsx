'use client';

import { DataGrid, type CellRendererProps, type ColDef, type SpanRowsParams } from '@gridfold/react';
import { useMemo, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { Select } from '../../site/select';
import { Stage } from '../stage';
import '../cells.css';
import { DAYS, makeLessons, TEACHERS, type Lesson } from './data';

type Key = 'day' | 'time' | 'teacher' | 'room';

/** The ways to look at the week: the columns that come first, in whose order the rows are. */
const VIEWS: Record<'day' | 'teacher' | 'room', { label: string; keys: Key[] }> = {
  day: { label: 'Day', keys: ['day', 'time'] },
  teacher: { label: 'Teacher', keys: ['teacher', 'day'] },
  room: { label: 'Room', keys: ['room', 'day'] },
};
type View = keyof typeof VIEWS;
const VIEW_CHOICES = (Object.keys(VIEWS) as View[]).map((value) => ({ value, label: VIEWS[value].label }));

const byDay = (a: string, b: string) => DAYS.indexOf(a) - DAYS.indexOf(b);
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function Booked({ value, data }: CellRendererProps<Lesson, number>) {
  if (!data) return null;
  const left = data.places - value;
  return (
    <span className={left <= 0 ? 'booked booked-full' : 'booked'}>
      <span className="progress-track" aria-hidden="true">
        <span className="progress-fill" style={{ width: `${Math.min(100, (100 * value) / data.places)}%` }} />
      </span>
      <span className="booked-left">{left <= 0 ? 'Full' : `${left} left`}</span>
    </span>
  );
}

const COLUMNS: (ColDef<Lesson> & { field: keyof Lesson })[] = [
  { field: 'day', headerName: 'Day', width: 150, filter: 'set', filterParams: { values: DAYS, sortValues: false }, comparator: byDay },
  { field: 'time', headerName: 'Time', width: 100, filter: 'set' },
  { field: 'name', headerName: 'Class', width: 180, flex: 1, minWidth: 150 },
  { field: 'level', headerName: 'Level', width: 130, filter: 'set' },
  {
    field: 'teacher',
    headerName: 'Teacher',
    width: 170,
    filter: 'set',
    editable: true,
    cellEditor: 'select',
    cellEditorParams: { values: TEACHERS },
  },
  { field: 'room', headerName: 'Room', width: 160, filter: 'set' },
  { field: 'booked', headerName: 'Places', width: 180, cellDataType: 'number', align: 'left', cellRenderer: Booked },
];
const DEFAULTS: ColDef<Lesson> = { sortable: true, resizable: true, filter: true, floatingFilter: true };

/** The columns of a view: the first ones have tall cells, each inside the one before it. */
function columnsFor(keys: Key[]): ColDef<Lesson>[] {
  const first = keys.map((key, at): ColDef<Lesson> => {
    const outer = keys.slice(0, at + 1);
    return {
      ...COLUMNS.find((column) => column.field === key)!,
      pinned: at === 0 ? 'left' : undefined,
      cellClass: at === 0 ? 'timetable-first' : undefined,
      spanRows: ({ data, nextData }: SpanRowsParams<Lesson>) => outer.every((field) => data[field] === nextData[field]),
    };
  });
  return [...first, ...COLUMNS.filter((column) => !keys.includes(column.field as Key))];
}

function inOrder(lessons: Lesson[], keys: Key[]): Lesson[] {
  const order: Key[] = [...keys, 'day', 'time'];
  return [...lessons].sort((a, b) => {
    for (const key of order) {
      const found = key === 'day' ? byDay(a.day, b.day) : byText(a[key], b[key]);
      if (found !== 0) return found;
    }
    return a.id - b.id;
  });
}

export function Timetable() {
  const theme = useDocsTheme();
  const [lessons] = useState(makeLessons);
  const [view, setView] = useState<View>('day');
  const columns = useMemo(() => columnsFor(VIEWS[view].keys), [view]);
  const rows = useMemo(() => inOrder(lessons, VIEWS[view].keys), [lessons, view]);

  return (
    <Stage
      title="Timetable"
      text="Rows of the same day share one tall cell, and its name follows as you scroll. Arrange the week by teacher or room."
      controls={<Select labelInside label="Arrange by" value={view} choices={VIEW_CHOICES} onChange={setView} />}
    >
      <DataGrid<Lesson>
        key={view}
        aria-label="Timetable"
        columnDefs={columns}
        defaultColDef={DEFAULTS}
        rowData={rows}
        getRowId={(params) => params.data.id}
        theme={theme}
        cellSelection
        fillHandle
        contextMenu
        statusBar
      />
    </Stage>
  );
}
