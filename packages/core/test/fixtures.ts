import { GridStore, type ColDef, type GridOptions } from '../src';

export interface Item {
  id: number;
  name: string;
  country: string | null;
  stock: number | null;
  price: number;
  date: string | null;
  open: boolean;
  tags?: string[];
}

export function makeItems(): Item[] {
  return [
    { id: 1, name: 'Zaria', country: 'Spain', stock: 120, price: 4.5, date: '2026-01-15', open: true },
    { id: 2, name: 'acorn', country: 'USA', stock: 80, price: 9, date: '2026-02-01', open: false },
    { id: 3, name: 'Birch', country: 'Germany', stock: null, price: 2.25, date: null, open: true },
    { id: 4, name: 'Nettle', country: 'UK', stock: 300, price: 3, date: '2026-03-20', open: true },
    { id: 5, name: 'Marigold', country: 'Spain', stock: 45, price: 12, date: '2026-01-02', open: false },
    { id: 6, name: 'Olive', country: 'Germany', stock: 210, price: 6.5, date: '2026-02-11', open: true },
    { id: 7, name: 'Gale', country: 'USA', stock: 15, price: 20, date: '2026-04-05', open: false },
    { id: 8, name: 'Linden', country: null, stock: 500, price: 1.5, date: '2026-03-01', open: true },
  ];
}

export const itemColumns: ColDef<Item>[] = [
  { field: 'id', width: 80, cellDataType: 'number' },
  { field: 'name', filter: 'text', editable: true },
  { field: 'country', filter: 'set' },
  { field: 'stock', filter: 'number', editable: true, cellDataType: 'number', aggFunc: 'sum' },
  { field: 'price', filter: 'number', editable: true, cellDataType: 'number', aggFunc: 'avg' },
  { field: 'date', filter: 'date' },
  { field: 'open', cellDataType: 'boolean' },
];

export function makeStore(options: Partial<GridOptions<Item>> = {}): GridStore<Item> {
  return new GridStore<Item>({
    columnDefs: itemColumns,
    rowData: makeItems(),
    getRowId: ({ data }) => data.id,
    ...options,
  });
}

/** The ids of the data rows displayed, in order. */
export function shownIds(store: GridStore<Item>): number[] {
  return store
    .getRows()
    .filter((node) => node.kind === 'data')
    .map((node) => node.data!.id);
}
