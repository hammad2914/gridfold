# Changelog

What changed in each version of `@gridfold/core` and `@gridfold/react`. Both packages always carry the
same version. Before 1.0, a minor version (0.x) may change the API.

## Unreleased

- Sorting several columns at once is much faster on columns with few repeated values, and later columns
  are now only sorted where earlier columns leave rows tied. Rows tied at `Infinity` also fall through to
  the next sort column instead of stopping there. Sorting by unique values is no slower than before.

## 0.5.0 (2027-01-01)

- Right-to-left layout: `rtl` turns the whole grid around for languages such as Arabic, Hebrew, Persian and
  Urdu. Columns start from the right, and scrolling, the arrow keys, resizing, menus and the calendar follow.
  Each text and number in it still reads in its own direction. The demo has a seventh grid, in Urdu, that shows it.
- `pinned: true` is the side the grid starts from, so it follows `rtl`. `'left'` and `'right'` stay where they say.
- A grid without `rtl` on a page that is itself right to left is now drawn from left to right, where its
  columns and its scrolling used to disagree.

## 0.4.0 (2027-01-01)

- Tall cells: with `spanRows` on a column, rows that follow each other with the same value share one cell,
  or the ones a function of yours joins. The value stays in view while you scroll past. Selecting, copying,
  editing, filling and the keyboard treat it as one cell.
- The demo has a sixth grid, a timetable that can be arranged by day, teacher or room.
- Focus stays in the grid when a change of value redraws the focused cell in another place.

## 0.3.0 (2026-12-31)

- Dates are picked from the grid's own calendar, in filters and in cells, and typed as `2024-03-05`. It
  shows months and years at a glance, works from the keyboard, and names days and months in the language of
  `localeText.calendarLanguage`. Dropdowns are the grid's own too. Both follow the theme, and look the same
  in every browser.
- The demo leaves more room for the grid on a laptop.
- Rows from a server: with `loadRows` the grid fetches rows as they come into view, so a list of any
  length can be shown without downloading it. Sorting, filters, the quick filter and pages are handed to
  your function. Rows that fail to load can be tried again.
- The demo has a fifth grid, a library of 1,000,000 books that is fetched in parts.
- The packages name the website as their homepage, so npm links to it.

## 0.2.0 (2026-12-30)

- Rows no longer run out at the tallest element a browser can draw, at several hundred thousand rows. The
  demo has a choice of 1,000,000.
- The website has a front page, with a grid to try, and a new look. The documentation starts at
  `/docs/getting-started/`.
- The demo shows four different grids: people, a budget to type in, weather readings that change as you
  watch, and recipes that open. Each uses the full width of the window.
- Documentation: the website is now a documentation site, with a guide for each feature, live examples
  that show the code they run, a reference of every option, method and type, and search. The demo moved
  to `/demo/`.
- Every member of the exported types has a one-line description, which editors show on hover.
- A fill handle: with `fillHandle`, drag the corner of the selected cells to copy their values over the
  cells above, below or beside them. Ctrl+D fills down from the keyboard, Escape gives up a drag, and one
  undo takes the whole fill back. In code: `fillRangeTo` and `fillDown`.
- Fixed: dragging down a pinned column also selected the column next to it.
- Fixed: dragging a selection past the bottom or right edge stopped growing over a scrollbar.
- Fixed: scrolling while dragging was slow on slow computers and too fast on fast screens.
- Fixed: grey and accent-coloured text was hard to read on selected cells in the dark theme.
- `totalRow` adds a row of totals that stays in place at the bottom.
- `pinnedTopRows` and `pinnedBottomRows` keep rows in place while the others scroll.
- `contextMenu` opens a menu on a right-click on a cell: cut, copy, paste and CSV export.
- The fill handle carries on numbers and dates in even steps; hold Ctrl to copy them. In code:
  `fillRangeTo(row, column, { series: true })`.
- Ctrl+R fills to the right, and Shift with Ctrl+D or Ctrl+R fills up or to the left. In code: `fillSelection`.
- The value-list filter shows every value, however many, and ticking one no longer reads all the rows again.
  The text `moreValues` is gone from `localeText`.
- A column can be set to an exact width from its menu, so it no longer needs a mouse.
- Groups are ordered by the `comparator` of the column they are grouped by.
- The number filter box reads ranges with thousands separators, such as `1,000..2,000`.
- `setSelectedIds` keeps one row when `rowSelection` is `'single'`.
- `applyColumnState` leaves a property alone when it is `undefined`, and respects the default minimum width.

## 0.1.0 (2026-12-29)

The first version.

- Row and column virtualization, per-row heights and pagination.
- Columns: resize, drag to reorder, pin left or right, hide and show, a column chooser, autosize, flex
  widths, multi-level header groups, column types and column spanning.
- Sorting on one or several columns, with custom comparators.
- Text, number, date and value-list filters, filter boxes under the headers, quick search, external and
  custom filters.
- Row grouping on any number of columns, a group bar, and totals (`sum`, `avg`, `min`, `max`, `count`,
  `first`, `last`, or a function).
- Master/detail rows drawn by your own component.
- Cell editing with text, number, date, select, checkbox and multi-line editors, custom editors, undo and
  redo, and a read-only mode for controlled data.
- Row selection, spreadsheet-style cell ranges, copy and paste, and a status bar.
- Keyboard use throughout, including column menus, filters, moving a column and opening a detail row.
- CSV export.
- Light, dark and system themes, three densities, and CSS custom properties for every colour and size.
- Replaceable text through `localeText`.
- Server rendering, for the Next.js App Router.
