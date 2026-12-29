# @gridfold/core

[![npm version](https://img.shields.io/npm/v/@gridfold/core?label=npm)](https://www.npmjs.com/package/@gridfold/core)
[![CI](https://img.shields.io/github/actions/workflow/status/hammad2914/gridfold/ci.yml?branch=main&label=CI)](https://github.com/hammad2914/gridfold/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/npm/l/@gridfold/core?label=licence)](https://github.com/hammad2914/gridfold/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/hammad2914/gridfold?style=flat&label=stars)](https://github.com/hammad2914/gridfold)

The engine under GridFold, with no DOM and no framework: column layout, sorting, filtering, grouping and
aggregation, selection, cell ranges, editing with undo, pagination and CSV export.

Most people want [`@gridfold/react`](https://www.npmjs.com/package/@gridfold/react), which draws this engine as a React component. Use the
core directly to build a grid for another UI library, or to run the same sorting, filtering and grouping
on a server.

```ts
import { GridStore } from '@gridfold/core';

const store = new GridStore({
  columnDefs: [{ field: 'department' }, { field: 'salary', aggFunc: 'sum' }],
  rowData: people,
});

store.setRowGroupColumns(['department']);
store.setSortModel([{ colId: 'salary', sort: 'desc' }]);

const unsubscribe = store.subscribe(() => draw(store.getRows()));
```

`GridStore` implements the `GridApi` interface described in the
[repository README](https://github.com/hammad2914/gridfold#readme).

MIT licensed.
