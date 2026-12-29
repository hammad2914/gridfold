# @gridfold/react

The GridFold data grid for React and Next.js: virtualized rows and columns, sorting, filtering, grouping
with totals, pinned columns, cell editing with undo, cell ranges with copy and paste, master/detail,
pagination and CSV export.

```tsx
import { DataGrid, type ColDef } from '@gridfold/react';
import '@gridfold/react/styles.css';

const columns: ColDef<Person>[] = [
  { field: 'name', pinned: 'left' },
  { field: 'department', filter: 'set' },
  { field: 'salary', cellDataType: 'number', editable: true },
];

<div style={{ height: 600 }}>
  <DataGrid columnDefs={columns} rowData={people} />
</div>;
```

Requires React 18 or later. Full documentation is in the
[repository README](https://github.com/hammad2914/gridfold#readme).

MIT licensed.
