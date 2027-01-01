'use client';

import { DataGrid, type ColDef, type LocaleText } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only

const books = [
  { id: 1, title: 'سمندر کے کنارے', author: 'نادیہ انور', price: 850, copies: 12 },
  { id: 2, title: 'پہاڑوں کی صبح', author: 'عمر فاروقی', price: 1200, copies: 4 },
  { id: 3, title: 'A Short Walk', author: 'Ella Marsh', price: 950, copies: 7 },
  { id: 4, title: 'باغ کی کہانی', author: 'سارہ ملک', price: 600, copies: 21 },
  { id: 5, title: 'آخری ریل گاڑی', author: 'بلال حسن', price: 1100, copies: 9 },
];
type Book = (typeof books)[number];

const urdu: Partial<LocaleText> = {
  filterPlaceholder: 'فلٹر…',
  sortAscending: 'بڑھتی ترتیب',
  sortDescending: 'گھٹتی ترتیب',
  totalRows: 'قطاریں',
};

const columns: ColDef<Book>[] = [
  // `true` pins to the side the grid starts from, which is the right here.
  { field: 'title', headerName: 'کتاب', width: 190, pinned: true },
  { field: 'author', headerName: 'مصنف', flex: 1, minWidth: 150 },
  { field: 'price', headerName: 'قیمت', cellDataType: 'number', editable: true },
  { field: 'copies', headerName: 'تعداد', cellDataType: 'number', editable: true },
];

export default function UrduGrid() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 300 }}>
      <DataGrid
        rtl
        theme={theme}
        columnDefs={columns}
        defaultColDef={{ filter: true, floatingFilter: true }}
        rowData={books}
        localeText={urdu}
        getRowId={(row) => row.data.id}
        cellSelection
        statusBar
      />
    </div>
  );
}
