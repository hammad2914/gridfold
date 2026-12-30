'use client';

import { DataGrid, type ColDef, type ColGroupDef, type GridApi } from '@gridfold/react';
import { useRef, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { formatWhole } from '../data';
import { Stage } from '../stage';
import { makeCosts, MONTHS, type Cost } from './data';

const dollars: ColDef<Cost>['valueFormatter'] = (p) => (typeof p.value === 'number' ? `$${formatWhole(p.value)}` : '');

const monthColumn = (name: string, month: number): ColDef<Cost> => ({
  colId: name,
  headerName: name,
  width: 92,
  cellDataType: 'number',
  editable: true,
  aggFunc: 'sum',
  valueGetter: (p) => p.data?.months[month],
  valueSetter: (p) => {
    p.data.months = p.data.months.map((old, at) => (at === month ? Number(p.newValue) || 0 : old));
    return true;
  },
  valueFormatter: dollars,
  cellClassRules: { 'over-limit': (p) => p.data != null && Number(p.value) > p.data.limit },
});

const COLUMNS: (ColDef<Cost> | ColGroupDef<Cost>)[] = [
  { field: 'area', headerName: 'Area', rowGroup: true, hide: true },
  { field: 'item', headerName: 'Cost', width: 190, pinned: 'left' },
  {
    field: 'limit',
    headerName: 'Limit a month',
    width: 124,
    cellDataType: 'number',
    editable: true,
    aggFunc: 'sum',
    valueFormatter: dollars,
  },
  ...['First quarter', 'Second quarter', 'Third quarter', 'Fourth quarter'].map((headerName, quarter) => ({
    headerName,
    children: MONTHS.slice(quarter * 3, quarter * 3 + 3).map((name, at) => monthColumn(name, quarter * 3 + at)),
  })),
  {
    colId: 'year',
    headerName: 'Year',
    width: 116,
    pinned: 'right',
    cellDataType: 'number',
    aggFunc: 'sum',
    cellClass: 'year-total',
    valueGetter: (p) => p.data?.months.reduce((sum, amount) => sum + amount, 0),
    valueFormatter: dollars,
  },
];

const DEFAULTS: ColDef<Cost> = { resizable: true, sortable: true };
const GROUP_COLUMN: ColDef<Cost> = { headerName: 'Area', width: 200, pinned: 'left' };

export function Budget() {
  const api = useRef<GridApi<Cost>>(null);
  const theme = useDocsTheme();
  // Typing changes the rows, so starting over makes them again.
  const [sheet, setSheet] = useState(() => ({ version: 0, costs: makeCosts() }));

  return (
    <Stage
      title="Budget"
      text={
        <>
          What a small café spends in a year. Type a new amount and the totals follow. Pull the corner of a cell to fill
          the ones beside it. Months over their limit are marked.
        </>
      }
      controls={
        <>
          <button
            type="button"
            className="action action-quiet"
            onClick={() => setSheet({ version: sheet.version + 1, costs: makeCosts() })}
          >
            Start over
          </button>
          <button type="button" className="action" onClick={() => api.current?.exportDataAsCsv({ fileName: 'budget.csv' })}>
            Download CSV
          </button>
        </>
      }
    >
      <DataGrid<Cost>
        key={sheet.version}
        ref={api}
        aria-label="Budget"
        columnDefs={COLUMNS}
        defaultColDef={DEFAULTS}
        autoGroupColumnDef={GROUP_COLUMN}
        rowData={sheet.costs}
        getRowId={(params) => params.data.id}
        groupDefaultExpanded={-1}
        theme={theme}
        cellSelection
        fillHandle
        contextMenu
        totalRow
        statusBar
      />
    </Stage>
  );
}
