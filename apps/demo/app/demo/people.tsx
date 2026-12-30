'use client';

import {
  DataGrid,
  type ColDef,
  type ColGroupDef,
  type DetailRendererProps,
  type GridApi,
  type GridDensity,
  type RowNode,
} from '@gridfold/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDocsTheme } from '../site/scheme';
import { DepartmentCell, ProgressCell, StatusCell } from './cells';
import {
  formatDay,
  formatPercent,
  formatWhole,
  LEVELS,
  makePeople,
  makeProjects,
  projectCount,
  STATUSES,
  type Level,
  type Person,
  type Project,
} from './data';
import { Options } from './options';
import { Stage } from './stage';

/* ------------------------------------------------------------------ */
/* Cells drawn by the demo                                             */
/* ------------------------------------------------------------------ */

const PROJECT_COLUMNS: ColDef<Project>[] = [
  { field: 'project', headerName: 'Project', flex: 1, minWidth: 150 },
  { field: 'role', headerName: 'Role', width: 130 },
  { field: 'started', headerName: 'Started', width: 130, cellDataType: 'date', valueFormatter: (p) => formatDay(p.value) },
  { field: 'days', headerName: 'Days', width: 90, cellDataType: 'number' },
];

const PROJECT_DEFAULTS: ColDef<Project> = { sortable: true, suppressHeaderMenuButton: true };

function Projects({ data }: DetailRendererProps<Person>) {
  const rows = useMemo(() => makeProjects(data), [data]);
  return (
    <div className="detail">
      <p className="detail-title">
        Projects for {data.name}: {rows.length} this year
      </p>
      <DataGrid<Project>
        columnDefs={PROJECT_COLUMNS}
        defaultColDef={PROJECT_DEFAULTS}
        rowData={rows}
        autoHeight
        density="compact"
        aria-label={`Projects for ${data.name}`}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

const COLUMNS: (ColDef<Person> | ColGroupDef<Person>)[] = [
  { field: 'name', headerName: 'Name', width: 200, pinned: 'left', showDetailToggle: true, enableRowGroup: false },
  {
    headerName: 'Job',
    children: [
      { field: 'department', headerName: 'Department', width: 170, filter: 'set', cellRenderer: DepartmentCell },
      { field: 'jobTitle', headerName: 'Job title', width: 180 },
      {
        field: 'level',
        headerName: 'Level',
        width: 120,
        filter: 'set',
        filterParams: { values: [...LEVELS], sortValues: false },
        // Junior, Mid, Senior, Lead: the order of the ladder, not of the alphabet.
        comparator: (a: Level, b: Level) => LEVELS.indexOf(a) - LEVELS.indexOf(b),
      },
    ],
  },
  {
    headerName: 'Place',
    children: [
      { field: 'country', headerName: 'Country', width: 160, filter: 'set' },
      { field: 'city', headerName: 'City', width: 140, filter: 'set' },
    ],
  },
  {
    headerName: 'Pay in US dollars a year',
    children: [
      {
        field: 'salary',
        headerName: 'Salary',
        width: 120,
        cellDataType: 'number',
        editable: true,
        aggFunc: 'avg',
        enableRowGroup: false,
        valueFormatter: (p) => formatWhole(p.value),
      },
      {
        field: 'bonusPct',
        headerName: 'Bonus',
        width: 100,
        cellDataType: 'number',
        editable: true,
        enableRowGroup: false,
        valueFormatter: (p) => formatPercent(p.value),
      },
      {
        colId: 'totalPay',
        headerName: 'Total pay',
        width: 140,
        cellDataType: 'number',
        aggFunc: 'sum',
        enableRowGroup: false,
        valueGetter: (p) => (p.data ? Math.round(p.data.salary * (1 + p.data.bonusPct / 100)) : undefined),
        valueFormatter: (p) => formatWhole(p.value),
      },
    ],
  },
  {
    headerName: 'Record',
    children: [
      {
        field: 'joined',
        headerName: 'Joined',
        width: 140,
        cellDataType: 'date',
        // Thousands of different days, to show that a long list of values stays quick.
        filter: 'set',
        enableRowGroup: false,
        valueFormatter: (p) => formatDay(p.value),
      },
      {
        field: 'reviewDate',
        headerName: 'Next review',
        width: 140,
        cellDataType: 'date',
        editable: true,
        enableRowGroup: false,
        valueFormatter: (p) => formatDay(p.value),
      },
      {
        field: 'status',
        headerName: 'Status',
        width: 150,
        filter: 'set',
        filterParams: { values: [...STATUSES], sortValues: false },
        editable: true,
        cellEditor: 'select',
        cellEditorParams: { values: STATUSES },
        cellRenderer: StatusCell,
      },
      {
        field: 'trainingPct',
        headerName: 'Training done',
        width: 150,
        cellDataType: 'number',
        align: 'left',
        enableRowGroup: false,
        cellRenderer: ProgressCell,
      },
      { field: 'fullTime', headerName: 'Full time', width: 120, cellDataType: 'boolean', editable: true },
    ],
  },
];

/** A detail row is as tall as its projects: the note above them, a compact header and one row each. */
function detailHeight({ node, data }: { node: RowNode<Person>; data: Person | undefined }) {
  return node.kind === 'detail' && data ? 92 + 28 * projectCount(data) : undefined;
}

const DEFAULTS: ColDef<Person> = { sortable: true, resizable: true, filter: true, floatingFilter: true };
const GROUP_COLUMN: ColDef<Person> = { headerName: 'Group', width: 230, pinned: 'left' };
const SELECTION = { mode: 'multiple' } as const;

const GROUP_CHOICES: { value: string; label: string }[] = [
  { value: '', label: 'Nothing' },
  { value: 'department', label: 'Department' },
  { value: 'country', label: 'Country' },
  { value: 'status', label: 'Status' },
  { value: 'department,level', label: 'Department, then level' },
  { value: 'country,city', label: 'Country, then city' },
];

const ROW_CHOICES = [1_000, 10_000, 100_000, 1_000_000];
const DENSITIES: { value: GridDensity; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'comfortable', label: 'Roomy' },
];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function Segmented<T extends string>({
  legend,
  name,
  value,
  choices,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  choices: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      <div className="segmented-track">
        {choices.map((choice) => (
          <label key={choice.value} className="segment">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function People() {
  const api = useRef<GridApi<Person>>(null);
  const [rowCount, setRowCount] = useState(100_000);
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState('');
  const [groupBy, setGroupBy] = useState('');
  const theme = useDocsTheme();
  const [density, setDensity] = useState<GridDensity>('standard');
  const [paged, setPaged] = useState(false);
  const [pinned, setPinned] = useState(false);

  const people = useMemo(() => makePeople(rowCount), [rowCount]);
  const pinnedPeople = useMemo(() => (pinned ? people.slice(0, 2) : null), [people, pinned]);
  const rowData = useMemo(() => (pinned ? people.slice(2) : people), [people, pinned]);

  // Searching 100,000 rows on every keystroke would lag behind the typing, so wait for a pause.
  useEffect(() => {
    const timer = setTimeout(() => setQuickFilter(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  const groupChoices = GROUP_CHOICES.some((choice) => choice.value === groupBy)
    ? GROUP_CHOICES
    : [...GROUP_CHOICES, { value: groupBy, label: 'Your own choice' }];

  return (
    <Stage
      title="People"
      text={
        <>
          {formatWhole(rowCount)} made-up people, with everything switched on. Drag across salaries to add them up, type
          to change one, or right-click for more.
        </>
      }
      controls={
        <>
          <label className="field field-grow">
            <span>Search every column</span>
            <input
              type="search"
              value={search}
              placeholder="A name, a city, a job title…"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Group rows by</span>
            <select
              value={groupBy}
              onChange={(e) => api.current?.setRowGroupColumns(e.target.value ? e.target.value.split(',') : [])}
            >
              {groupChoices.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Rows</span>
            <select value={rowCount} onChange={(e) => setRowCount(Number(e.target.value))}>
              {ROW_CHOICES.map((count) => (
                <option key={count} value={count}>
                  {formatWhole(count)}
                </option>
              ))}
            </select>
          </label>
          <Options>
            <Segmented legend="Row height" name="density" value={density} choices={DENSITIES} onChange={setDensity} />
            <label className="check">
              <input type="checkbox" checked={paged} onChange={(e) => setPaged(e.target.checked)} />
              <span>Split the rows into pages</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              <span>Keep the first two people in place</span>
            </label>
          </Options>
          <button type="button" className="action" onClick={() => api.current?.exportDataAsCsv({ fileName: 'people.csv' })}>
            Download CSV
          </button>
        </>
      }
    >
      <DataGrid<Person>
        ref={api}
        aria-label="People"
        columnDefs={COLUMNS}
        defaultColDef={DEFAULTS}
        autoGroupColumnDef={GROUP_COLUMN}
        rowData={rowData}
        getRowId={(params) => params.data.id}
        theme={theme}
        density={density}
        quickFilterText={quickFilter}
        rowSelection={SELECTION}
        cellSelection
        fillHandle
        contextMenu
        totalRow
        pinnedTopRows={pinnedPeople}
        showGroupBar
        statusBar
        masterDetail
        detailRenderer={Projects}
        getRowHeight={detailHeight}
        pagination={paged}
        pageSize={100}
        onColumnRowGroupChanged={(event) => setGroupBy(event.rowGroupColumns.join(','))}
      />
    </Stage>
  );
}
