import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataGrid } from '../src/DataGrid';
import type { CellRendererProps, ColDef } from '../src/types';

interface Fruit {
  id: number;
  name: string;
  price: number;
  organic: boolean;
}

const fruit: Fruit[] = [
  { id: 1, name: 'Apple', price: 1.2, organic: true },
  { id: 2, name: 'Banana', price: 0.5, organic: false },
  { id: 3, name: 'Cherry', price: 6, organic: true },
];

const columns: ColDef<Fruit>[] = [
  { field: 'name', filter: true, floatingFilter: true },
  { field: 'price', cellDataType: 'number', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
  { field: 'organic', cellDataType: 'boolean' },
];

/**
 * These tests draw the grid to a string, the way a Next.js server does. There is no browser
 * here, so they cover what is drawn first, before anything is measured or clicked.
 */
describe('DataGrid on the server', () => {
  it('draws headers, rows and formatted values without a browser', () => {
    const html = renderToString(<DataGrid columnDefs={columns} rowData={fruit} aria-label="Fruit" />);

    expect(html).toContain('role="grid"');
    expect(html).toContain('aria-label="Fruit"');
    expect(html).toContain('aria-rowcount="4"');
    for (const header of ['Name', 'Price', 'Organic']) expect(html).toContain(`>${header}</span>`);
    for (const value of ['Apple', 'Banana', 'Cherry', '$1.20', '$0.50', '$6.00']) expect(html).toContain(value);
    expect(html.match(/role="gridcell"/g)).toHaveLength(9);
  });

  it('draws only the rows near the top of a long list', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: i, name: `Row ${i}`, price: i, organic: false }));
    const html = renderToString(<DataGrid columnDefs={columns} rowData={many} />);

    const drawn = html.match(/role="row" class="gf-row/g)?.length ?? 0;
    expect(drawn).toBeGreaterThan(10);
    expect(drawn).toBeLessThan(60);
    expect(html).toContain('Row 0');
    expect(html).not.toContain('Row 4999');
    expect(html).toContain('aria-rowcount="5001"');
  });

  it('applies the sort, the theme and the density it is given', () => {
    const sorted: ColDef<Fruit>[] = [{ field: 'name', sort: 'desc' }, { field: 'price' }];
    const html = renderToString(<DataGrid columnDefs={sorted} rowData={fruit} theme="dark" density="compact" />);

    expect(html).toContain('data-gf-theme="dark"');
    expect(html).toContain('gf-density-compact');
    expect(html).toContain('aria-sort="descending"');
    expect(html.indexOf('Cherry')).toBeLessThan(html.indexOf('Banana'));
    expect(html.indexOf('Banana')).toBeLessThan(html.indexOf('Apple'));
  });

  it('draws cells with the component a column names', () => {
    const Price = ({ value, data }: CellRendererProps<Fruit, number>) => (
      <strong data-fruit={data?.name}>{value > 5 ? 'dear' : 'cheap'}</strong>
    );
    const html = renderToString(
      <DataGrid columnDefs={[{ field: 'name' }, { field: 'price', cellRenderer: Price }]} rowData={fruit} />
    );

    expect(html).toContain('<strong data-fruit="Cherry">dear</strong>');
    expect(html).toContain('<strong data-fruit="Apple">cheap</strong>');
  });

  it('says so when there is nothing to show, and while loading', () => {
    expect(renderToString(<DataGrid columnDefs={columns} rowData={[]} />)).toContain('No rows to show');
    expect(renderToString(<DataGrid columnDefs={columns} rowData={fruit} quickFilterText="zzz" />)).toContain(
      'No rows match the filters'
    );
    const loading = renderToString(<DataGrid columnDefs={columns} rowData={null} loading />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('Loading');
  });

  it('draws group rows with their totals', () => {
    const grouped: ColDef<Fruit>[] = [
      { field: 'organic', rowGroup: true },
      { field: 'name' },
      { field: 'price', cellDataType: 'number', aggFunc: 'sum', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
    ];
    const html = renderToString(
      <DataGrid columnDefs={grouped} rowData={fruit} groupDefaultExpanded={-1} showGroupBar statusBar pagination />
    );

    expect(html).toContain('gf-row-group');
    expect(html).toContain('$7.20'); // organic: 1.20 + 6.00
    expect(html).toContain('gf-group-bar');
    expect(html).toContain('gf-status-bar');
    expect(html).toContain('gf-pagination');
  });

  it('draws pinned rows and the total row around the others', () => {
    const totals: ColDef<Fruit>[] = [
      { field: 'name' },
      { field: 'price', aggFunc: 'sum', valueFormatter: (p) => `$${p.value.toFixed(2)}` },
      { field: 'organic', cellDataType: 'boolean' },
    ];
    const pinned = [{ id: 9, name: 'Damson', price: 2, organic: true }];
    const html = renderToString(<DataGrid columnDefs={totals} rowData={fruit} pinnedTopRows={pinned} totalRow />);

    const order = ['Damson', 'Apple', 'Cherry', 'Total', '$7.70'].map((text) => html.indexOf(text));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    // The header, the pinned row, three rows and the total.
    expect(html).toContain('aria-rowcount="6"');
    for (let i = 1; i <= 6; i++) expect(html.split(`aria-rowindex="${i}"`)).toHaveLength(2);
  });

  it('counts the header as one row, however many levels of column groups it has', () => {
    const html = renderToString(
      <DataGrid
        columnDefs={[{ headerName: 'Fruit', children: [{ field: 'name' }, { field: 'price' }] }, { field: 'organic' }]}
        rowData={fruit}
      />
    );

    expect(html).toContain('>Fruit</span>');
    expect(html.match(/aria-rowindex="1"/g)).toHaveLength(1);
    expect(html).toContain('aria-rowcount="4"');
    expect(html).toContain('aria-rowindex="2"');
    expect(html).toContain('aria-rowindex="4"');
    expect(html).not.toContain('aria-rowindex="5"');
  });

  it('lets the keyboard reach a header that cannot be sorted', () => {
    const html = renderToString(
      <DataGrid columnDefs={[{ field: 'name', sortable: false }, { field: 'price' }]} rowData={fruit} />
    );

    // The first header is the one tab stop of the header row, sortable or not.
    expect(html).toMatch(/<span class="gf-header-label" tabindex="0">/);
    expect(html).toMatch(/<button type="button" class="gf-header-label" tabindex="-1">/);
  });

  it('names its controls from the locale text, with the column where there is one', () => {
    const html = renderToString(
      <DataGrid
        columnDefs={columns}
        rowData={fruit}
        pagination
        localeText={{ filterFor: 'Narrow {column}', columnMenuFor: 'More for {column}', pagination: 'Leaves' }}
      />
    );

    expect(html).toContain('aria-label="Narrow Name"');
    expect(html).toContain('aria-label="More for Price"');
    expect(html).toContain('<nav class="gf-pagination" aria-label="Leaves">');
  });

  it('draws the places of rows that are still to load, and calls nothing with them', () => {
    const never = () => {
      throw new Error('Called for a row without data');
    };
    const html = renderToString(
      <DataGrid
        columnDefs={[
          { field: 'name', cellRenderer: never, cellClass: never, tooltipValueGetter: never },
          { field: 'price', valueFormatter: never, valueGetter: never, cellStyle: never },
        ]}
        loadRows={never}
        getRowClass={never}
        getRowStyle={never}
        isRowSelectable={never}
        rowSelection={{ mode: 'multiple' }}
        rowClassRules={{ never }}
      />
    );
    expect(html).toContain('gf-skeleton');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-rowcount="-1"');
    expect(html).toContain('aria-label="Loading…"');
  });
});

describe('cells that rows share', () => {
  const shared: ColDef<{ id: number; kind: string; shelf: string; name: string }>[] = [
    { field: 'kind', spanRows: true, pinned: 'left' },
    { field: 'shelf', spanRows: true },
    { field: 'name', colSpan: () => 3 },
    { colId: 'again', field: 'kind', spanRows: true },
  ];
  const rows = [
    { id: 1, kind: 'Fruit', shelf: 'Top', name: 'Apple' },
    { id: 2, kind: 'Fruit', shelf: 'Low', name: 'Banana' },
    { id: 3, kind: 'Fruit', shelf: 'Low', name: 'Cherry' },
    { id: 4, kind: 'Nut', shelf: 'Low', name: 'Almond' },
  ];

  it('are drawn once, beside a section of the right width for every pinned side', () => {
    const html = renderToString(<DataGrid columnDefs={shared} rowData={rows} />);
    expect(html.match(/>Fruit<\/span>/g)).toHaveLength(2);
    expect(html.match(/>Low<\/span>/g)).toHaveLength(1);
    expect(html.match(/aria-rowspan="3"/g)).toHaveLength(3);
    // The tall cell for the shelf starts in a row without a tall pinned cell, and must not slide under it.
    const tallRows = html.split('class="gf-tall-row"').slice(1);
    expect(tallRows).toHaveLength(2);
    for (const row of tallRows) expect(row).toContain('gf-pinned-left');
  });

  it('are not covered by a cell that spans columns', () => {
    const html = renderToString(<DataGrid columnDefs={shared} rowData={rows} />);
    const name = /style="inset-inline-start:160px;width:(\d+)px"[^>]*data-col-id="name"/.exec(html);
    expect(name?.[1]).toBe('160');
  });
});

describe('a grid from right to left', () => {
  const sides: ColDef<Fruit>[] = [
    { field: 'name', pinned: true },
    { field: 'price', cellDataType: 'number' },
    { field: 'organic', pinned: 'left', align: 'left' },
  ];

  it('starts with the columns on the right, and aligns what it is not told how to', () => {
    const html = renderToString(<DataGrid columnDefs={sides} rowData={fruit} rtl />);
    expect(html).toMatch(/class="gf-grid[^"]*" dir="rtl"/);
    const row = html.slice(html.indexOf('data-row-index="0"'), html.indexOf('data-row-index="1"'));
    const places = ['gf-pinned-right gf-pinned-start', 'gf-center', 'gf-pinned-left gf-pinned-end'].map((c) => row.indexOf(c));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places[0]).toBeGreaterThan(-1);
    expect(row).toMatch(/gf-align-right"[^>]*data-col-id="name"/);
    expect(row).toMatch(/gf-align-left gf-align-end"[^>]*data-col-id="price"/);
    expect(row).toMatch(/gf-align-left gf-align-end"[^>]*data-col-id="organic"/);
  });

  it('writes each text in its own direction, but not what a component draws', () => {
    const Name = ({ value }: CellRendererProps<Fruit, string>) => <b>{value}</b>;
    const html = renderToString(
      <DataGrid columnDefs={[{ field: 'name', cellRenderer: Name }, { field: 'price' }]} rowData={fruit} rtl />
    );
    expect(html).toContain('<span class="gf-cell-content"><b>Apple</b></span>');
    expect(html).toContain('<span class="gf-cell-content" dir="auto">1.2</span>');
    expect(renderToString(<DataGrid columnDefs={sides} rowData={fruit} />)).not.toContain('dir="auto"');
  });
});
