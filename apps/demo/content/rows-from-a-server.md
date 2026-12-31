---
title: Rows from a server
description: Show a list too long to download. The grid fetches the rows as they come into view, and your server sorts and filters them.
---

With `rowData` the browser holds every row. With `loadRows` it holds only the rows near the ones in
view: the grid asks for them as the user scrolls, in blocks of 100. The list can be of any length. The
[Library demo](/demo/library/) shows 1,000,000 books this way.

Use `rowData` when the whole list can be downloaded in a moment, up to some tens of thousands of rows.
Everything in the grid then works on all of them.

## Loading rows {#loading}

`loadRows` is a function of yours. It gets the rows asked for and returns them, with the number of rows
there are in all.

```tsx
<DataGrid
  columnDefs={columns}
  getRowId={(row) => row.data.id}
  loadRows={async ({ startRow, endRow, sortModel, filterModel, quickFilterText, signal }) => {
    const response = await fetch('/api/people', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startRow, endRow, sortModel, filterModel, quickFilterText }),
      signal,
    });
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    return response.json(); // { rows: [...], rowCount: 48210 }
  }}
/>
```

{{example rows-from-a-server}}

| It receives | What it is |
| --- | --- |
| `startRow`, `endRow` | The rows to return: from `startRow` up to, and not including, `endRow`. Both count from 0 |
| `sortModel` | The columns to sort by, such as `[{ colId: 'salary', sort: 'desc' }]` |
| `filterModel` | The [filters](/docs/sorting-and-filtering/#filter-models) that are on, by column id |
| `quickFilterText` | The text of the quick filter |
| `signal` | Cancels the request when its rows are no longer wanted. Hand it to `fetch` |

- Return every row asked for. Only the last block of the list may be shorter.
- **Always sort by something that is different for every row**, such as the id, after the columns in
  `sortModel`. A database is free to return equal rows in any order, and a row could then show up twice.
- Give the grid `getRowId`. Without it a row is known by its place, and the selection is lost when the
  order changes.
- The function can be written in place, as above. A new function does not load anything again.

## If your server counts in pages {#pages}

A block always starts at a multiple of `loadBlockSize`, so it is a page:

```tsx
const pageSize = endRow - startRow;
const page = startRow / pageSize; // Counted from 0.
```

## If the number of rows is not known {#unknown}

Leave `rowCount` out. The grid then adds rows as the user nears the end, until an answer holds fewer
rows than it asked for. The scrollbar grows along the way, and the user cannot jump to the end.

## Sorting and filtering {#sorting}

The headers, the filters and `quickFilterText` work as always, but the grid does not sort or filter:
it asks for the rows again, and shows them in the order they come. A column's `comparator` and
`filterValueGetter` are not used.

A value-list filter cannot know the values of rows it has never seen, so name them:

```tsx
{ field: 'department', filter: 'set', filterParams: { values: ['Design', 'Engineering', 'Sales'] } }
```

If you filter by something outside the grid, call `api.onExternalFilterChanged()` when it changes, and
the grid starts over.

## Pages {#pagination}

Add `pagination`, and each page is fetched when the user turns to it. A block is then as large as a
page, unless you set `loadBlockSize`.

## When rows change {#changing}

| To | Call |
| --- | --- |
| Fetch the rows in view again, after a change on the server | `api.reloadRows()`. The old rows stay until the new ones are here |
| Show a changed row that is loaded | `api.applyTransaction({ update: [row] })` |
| Save what the user typed | Your server, from [`onCellValueChanged`](/docs/editing/#data) |

## When loading fails {#errors}

If `loadRows` throws, or its promise is rejected, the grid tells the user and offers a **Try again**
button. The error itself is written to the browser's console. `api.retryLoadRows()` does what the button does, and
[`localeText`](/docs/theming/#text) changes the words.

## Settings {#settings}

| Option | What it does | Default |
| --- | --- | --- |
| `loadBlockSize` | Rows asked for at a time | 100, or `pageSize` with `pagination` |
| `maxLoadedBlocks` | Blocks kept in memory. The ones farthest from the view are let go first | 100 |

## What works differently {#limits}

The grid never treats the rows it has as if they were all of them. So with `loadRows`:

- Rows cannot be grouped, there is no total row, and rows have no detail row. For totals, ask your
  server and pass the answer as [`pinnedBottomRows`](/docs/rows/#pinned).
- All rows have the same height: `getRowHeight` is not used.
- Selecting all rows works for a page, with `pagination` and `selectAll: 'page'` in
  [`rowSelection`](/docs/selection/#rows). Otherwise there is no checkbox in the header.
- Copying copies the rows that are loaded, and the status bar adds up a range only when all of it is.
- The right-click menu does not offer a CSV of all rows. Let your server make that file.
- With `autoHeight` every row is in view, so every row is fetched. Use it only with `pagination`.

In callbacks a row that is still to load has `node.kind === 'loading'` and no `data`. Your renderers,
formatters and row classes are not called for it.
