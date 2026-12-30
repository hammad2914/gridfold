'use client';

import { DataGrid, type ColDef, type GridApi } from '@gridfold/react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { DepartmentCell, ProgressCell, StatusCell } from '../demo/cells';
import { formatDay, formatWhole, makePeople, STATUSES, type Person } from '../demo/data';
import { useDocsTheme } from '../site/scheme';

const COLUMNS: ColDef<Person>[] = [
  { field: 'name', headerName: 'Name', width: 190, flex: 1, minWidth: 160, enableRowGroup: false },
  { field: 'department', headerName: 'Department', width: 170, filter: 'set', cellRenderer: DepartmentCell },
  { field: 'jobTitle', headerName: 'Job title', width: 180 },
  { field: 'city', headerName: 'City', width: 130, filter: 'set' },
  {
    field: 'salary',
    headerName: 'Salary',
    width: 130,
    cellDataType: 'number',
    editable: true,
    aggFunc: 'avg',
    valueFormatter: (p) => (typeof p.value === 'number' ? `$${formatWhole(p.value)}` : ''),
  },
  { field: 'joined', headerName: 'Joined', width: 130, cellDataType: 'date', valueFormatter: (p) => formatDay(p.value) },
  {
    field: 'status',
    headerName: 'Status',
    width: 130,
    filter: 'set',
    filterParams: { values: [...STATUSES], sortValues: false },
    cellRenderer: StatusCell,
  },
  { field: 'trainingPct', headerName: 'Training', width: 140, cellDataType: 'number', align: 'left', cellRenderer: ProgressCell },
];
const DEFAULTS: ColDef<Person> = { sortable: true, resizable: true, filter: true };
const GROUP_COLUMN: ColDef<Person> = { headerName: 'Department', width: 230 };

/** What the buttons over the grid do to it. Each starts from the plain list. */
const VIEWS: { name: string; show: (api: GridApi<Person>) => void }[] = [
  { name: 'Everyone', show: () => {} },
  { name: 'Best paid first', show: (api) => api.setSortModel([{ colId: 'salary', sort: 'desc' }]) },
  {
    name: 'Designers only',
    show: (api) => api.setColumnFilter('department', { filterType: 'set', values: ['Design'] }),
  },
  {
    name: 'By department',
    show: (api) => {
      api.setRowGroupColumns(['department']);
      const first = api.getDisplayedRowAt(0);
      if (first) api.setGroupExpanded(first, true);
    },
  },
  {
    name: 'Add up some cells',
    show: (api) => api.setCellRanges([{ startRow: 1, endRow: 6, startColId: 'salary', endColId: 'salary' }]),
  },
];

const COUNTS = [1_000, 100_000, 1_000_000];

/** The grid at the top of the front page, with buttons that show what it can do. */
export function HeroGrid() {
  const api = useRef<GridApi<Person>>(null);
  const theme = useDocsTheme();
  const [view, setView] = useState('Everyone');
  const [wanted, setWanted] = useState(COUNTS[0]!);
  const [count, setCount] = useState(COUNTS[0]!);
  const people = useMemo(() => makePeople(count), [count]);

  const show = (choice: (typeof VIEWS)[number]) => {
    const grid = api.current;
    if (!grid) return;
    setView(choice.name);
    grid.setRowGroupColumns([]);
    grid.setFilterModel(null);
    grid.setSortModel([]);
    grid.clearCellRanges();
    grid.ensureIndexVisible(0);
    choice.show(grid);
  };

  const load = (next: number) => {
    setWanted(next);
    // Making a million people takes a moment, so let the browser show the choice first.
    requestAnimationFrame(() => setTimeout(() => setCount(next)));
  };

  return (
    <div className="hero-sheet">
      <div className="hero-bar">
        <div className="hero-views" role="group" aria-label="Show in the grid">
          {VIEWS.map((choice) => (
            <button key={choice.name} type="button" aria-pressed={view === choice.name} onClick={() => show(choice)}>
              {choice.name}
            </button>
          ))}
        </div>
        <fieldset className="hero-counts">
          <legend>Rows</legend>
          {COUNTS.map((choice) => (
            <label key={choice} className={choice === 1_000_000 ? 'hero-count-most' : undefined}>
              <input type="radio" name="hero-rows" checked={wanted === choice} onChange={() => load(choice)} />
              <span>{formatWhole(choice)}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="hero-grid">
        <DataGrid<Person>
          ref={api}
          aria-label="People"
          columnDefs={COLUMNS}
          defaultColDef={DEFAULTS}
          autoGroupColumnDef={GROUP_COLUMN}
          rowData={people}
          getRowId={(params) => params.data.id}
          theme={theme}
          loading={wanted !== count}
          cellSelection
          fillHandle
          contextMenu
          statusBar
        />
      </div>
      <p className="hero-note">
        This is the grid itself, running in your browser. The <Link href="/demo/">full demo</Link> has every feature
        switched on.
      </p>
    </div>
  );
}
