# Changelog

What changed in each version of `@gridfold/core` and `@gridfold/react`. Both packages always carry the
same version. Before 1.0, a minor version (0.x) may change the API.

## Unreleased

- A fill handle: with `fillHandle`, drag the corner of the selected cells to copy their values over the
  cells above, below or beside them. Ctrl+D fills down from the keyboard, Escape gives up a drag, and one
  undo takes the whole fill back. In code: `fillRangeTo` and `fillDown`.
- Fixed: dragging down a pinned column also selected the column next to it.
- Fixed: dragging a selection past the bottom or right edge stopped growing over a scrollbar.
- Fixed: scrolling while dragging was slow on slow computers and too fast on fast screens.
- Fixed: grey and accent-coloured text was hard to read on selected cells in the dark theme.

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
