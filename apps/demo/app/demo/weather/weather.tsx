'use client';

import { DataGrid, type CellRendererProps, type ColDef, type GridApi } from '@gridfold/react';
import { useEffect, useRef, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { Stage } from '../stage';
import { makeStations, nextReading, SKIES, type Station } from './data';

const STATIONS = makeStations();

/** A new key for each report starts the highlight again, and the first reading has none. */
function TemperatureCell({ data, value }: CellRendererProps<Station, number>) {
  return (
    <span key={data?.reports} className={data?.reports ? 'reading reading-new' : 'reading'}>
      {value.toFixed(1)}°
    </span>
  );
}

function WindCell({ data }: CellRendererProps<Station, number>) {
  if (!data) return null;
  return (
    <span className="wind">
      {data.wind} km/h
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: `rotate(${data.from}deg)` }}>
        <path d="M6 1v10M2.5 7.5 6 11l3.5-3.5" />
      </svg>
    </span>
  );
}

function TrendCell({ data }: CellRendererProps<Station>) {
  if (!data) return null;
  const low = Math.min(...data.trend);
  const span = Math.max(...data.trend) - low || 1;
  const points = data.trend.map((value, at) => `${(at / (data.trend.length - 1)) * 116 + 2},${20 - ((value - low) / span) * 16}`);
  return (
    <svg className="trend" width="120" height="22" viewBox="0 0 120 22" aria-hidden="true">
      <polyline points={points.join(' ')} />
      <circle cx="118" cy={points.at(-1)!.split(',')[1]} r="2" />
    </svg>
  );
}

const COLUMNS: ColDef<Station>[] = [
  { field: 'city', headerName: 'City', width: 180, flex: 1, minWidth: 150, pinned: 'left' },
  { field: 'country', headerName: 'Country', width: 200, flex: 1, minWidth: 160, filter: 'set' },
  {
    field: 'temperature',
    headerName: 'Temperature',
    width: 150,
    cellDataType: 'number',
    sort: 'desc',
    cellRenderer: TemperatureCell,
  },
  { colId: 'trend', headerName: 'Lately', width: 160, sortable: false, filter: false, cellRenderer: TrendCell },
  { field: 'wind', headerName: 'Wind', width: 140, cellDataType: 'number', cellRenderer: WindCell },
  { field: 'humidity', headerName: 'Humidity', width: 130, cellDataType: 'number', valueFormatter: (p) => `${p.value}%` },
  { field: 'sky', headerName: 'Sky', width: 140, filter: 'set', filterParams: { values: [...SKIES], sortValues: false } },
  { field: 'reports', headerName: 'Reports', width: 120, cellDataType: 'number' },
];
const DEFAULTS: ColDef<Station> = { sortable: true, resizable: true, filter: true, floatingFilter: true };

export function Weather() {
  const api = useRef<GridApi<Station>>(null);
  const latest = useRef(STATIONS);
  const theme = useDocsTheme();
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const reporting = new Set(Array.from({ length: 6 }, () => Math.floor(Math.random() * latest.current.length)));
      const update: Station[] = [];
      latest.current = latest.current.map((station, at) => {
        if (!reporting.has(at)) return station;
        const next = nextReading(station);
        update.push(next);
        return next;
      });
      api.current?.applyTransaction({ update });
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  return (
    <Stage
      title="Weather"
      text={
        <>
          New readings every second, and the warmest city stays on top. Sort by another column, or filter while it runs.
          The readings are made up.
        </>
      }
      controls={
        <button type="button" className="action" onClick={() => setRunning(!running)}>
          {running ? 'Pause' : 'Carry on'}
        </button>
      }
    >
      <DataGrid<Station>
        ref={api}
        aria-label="Weather"
        columnDefs={COLUMNS}
        defaultColDef={DEFAULTS}
        rowData={STATIONS}
        getRowId={(params) => params.data.id}
        theme={theme}
        cellSelection
        contextMenu
        statusBar
      />
    </Stage>
  );
}
