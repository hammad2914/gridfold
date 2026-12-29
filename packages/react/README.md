# @gridfold/react

[![npm version](https://img.shields.io/npm/v/@gridfold/react?label=npm)](https://www.npmjs.com/package/@gridfold/react)
[![CI](https://img.shields.io/github/actions/workflow/status/hammad2914/gridfold/ci.yml?branch=main&label=CI)](https://github.com/hammad2914/gridfold/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/npm/l/@gridfold/react?label=licence)](https://github.com/hammad2914/gridfold/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/hammad2914/gridfold?style=flat&label=stars)](https://github.com/hammad2914/gridfold)

**[Try the live demo](https://hammad2914.github.io/gridfold/)**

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
