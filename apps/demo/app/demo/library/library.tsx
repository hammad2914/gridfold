'use client';

import { DataGrid, type ColDef, type LoadRowsRequest } from '@gridfold/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { Options } from '../options';
import { Stage } from '../stage';
import { BOOK_COUNT, LANGUAGES, SUBJECTS, type Book, type BookAnswer, type BookQuestion } from './books';
import { Select } from '../../site/select';

// A fixed locale, so the server and the browser write the same text.
const whole = new Intl.NumberFormat('en-US');

const COLUMNS: ColDef<Book>[] = [
  { field: 'title', headerName: 'Title', width: 300, flex: 2, minWidth: 220 },
  { field: 'author', headerName: 'Author', width: 190, flex: 1, minWidth: 160 },
  { field: 'subject', headerName: 'Subject', width: 140, filter: 'set', filterParams: { values: SUBJECTS } },
  { field: 'language', headerName: 'Language', width: 140, filter: 'set', filterParams: { values: LANGUAGES } },
  { field: 'year', headerName: 'Year', width: 110, cellDataType: 'number' },
  { field: 'pages', headerName: 'Pages', width: 110, cellDataType: 'number' },
  {
    field: 'loans',
    headerName: 'Times borrowed',
    width: 160,
    cellDataType: 'number',
    valueFormatter: (p) => whole.format(p.value),
  },
];
const DEFAULTS: ColDef<Book> = { sortable: true, resizable: true, filter: true, floatingFilter: true };
const SELECTION = { mode: 'multiple' } as const;

/** Asks the thread that plays the server, and forgets about answers nobody waits for any more. */
class BookServer {
  private readonly worker = new Worker(new URL('./server.worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, (answer: BookAnswer) => void>();
  private lastId = 0;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<{ id: number; answer: BookAnswer }>) => {
      this.waiting.get(data.id)?.(data.answer);
      this.waiting.delete(data.id);
    };
  }

  ask(question: BookQuestion, signal: AbortSignal): Promise<BookAnswer> {
    const id = ++this.lastId;
    signal.addEventListener('abort', () => this.waiting.delete(id));
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.worker.postMessage({ id, question });
    });
  }

  close() {
    this.worker.terminate();
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const DELAYS = [
  { value: 0, label: 'None' },
  { value: 150, label: 'Quick, 0.15 seconds' },
  { value: 1500, label: 'Slow, 1.5 seconds' },
];

export function Library() {
  const theme = useDocsTheme();
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState('');
  const [delay, setDelay] = useState(150);
  const [offline, setOffline] = useState(false);
  const [fetched, setFetched] = useState({ rows: 0, requests: 0 });

  const server = useRef<BookServer | null>(null);
  useEffect(
    () => () => {
      server.current?.close();
      server.current = null;
    },
    []
  );

  // Searching a million books for every letter typed is work the server can be spared.
  useEffect(() => {
    const timer = setTimeout(() => setQuickFilter(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadRows = useCallback(
    async ({ startRow, endRow, sortModel, filterModel, quickFilterText, signal }: LoadRowsRequest<Book>) => {
      await pause(delay);
      if (offline) throw new Error('The demo is set to lose its connection.');
      server.current ??= new BookServer();
      const answer = await server.current.ask({ startRow, endRow, sortModel, filterModel, quickFilterText }, signal);
      setFetched((so) => ({ rows: so.rows + answer.rows.length, requests: so.requests + 1 }));
      return answer;
    },
    [delay, offline]
  );

  return (
    <Stage
      title="Library"
      text={
        <>
          A million books, and the page never holds them all. It fetches the rows you scroll to, and the server does the
          sorting and filtering.{' '}
          <span className="fetched">
            Fetched so far: <strong>{whole.format(fetched.rows)}</strong> of {whole.format(BOOK_COUNT)} rows, in{' '}
            <strong>{whole.format(fetched.requests)}</strong> {fetched.requests === 1 ? 'request' : 'requests'}.
          </span>
        </>
      }
      controls={
        <>
          <label className="grid-search">
            <span className="visually-hidden">Search every column</span>
            <input
              type="search"
              value={search}
              placeholder="Lighthouse, Nakamura, 1998…"
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <Options>
            <div className="field">
              <span aria-hidden="true">Answer time of the server</span>
              <Select label="Answer time of the server" value={delay} choices={DELAYS} onChange={setDelay} />
            </div>
            <label className="check">
              <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} />
              Lose the connection
            </label>
          </Options>
        </>
      }
    >
      <DataGrid<Book>
        aria-label="Library"
        columnDefs={COLUMNS}
        defaultColDef={DEFAULTS}
        loadRows={loadRows}
        getRowId={(params) => params.data.id}
        quickFilterText={quickFilter}
        rowSelection={SELECTION}
        cellSelection
        contextMenu
        statusBar
        theme={theme}
      />
    </Stage>
  );
}
