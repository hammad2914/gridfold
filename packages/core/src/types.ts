import type { ColumnFilterModel, FilterModel, SetFilterValue } from './filters';
import type { LocaleText } from './locale';

export type RowId = string;
export type SortDirection = 'asc' | 'desc';
export type PinnedSide = 'left' | 'right' | null;
export type RowKind = 'data' | 'group' | 'detail';
export type CellDataType = 'text' | 'number' | 'date' | 'boolean';
export type BuiltInFilter = 'text' | 'number' | 'date' | 'set';
export type BuiltInEditor = 'text' | 'number' | 'date' | 'select' | 'checkbox' | 'largeText';
export type AggFuncName = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'first' | 'last';

/** Column ids of the columns the grid adds by itself. */
export const GROUP_COLUMN_ID = 'gf:group';
export const SELECTION_COLUMN_ID = 'gf:select';

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

export interface RowNode<TData = any> {
  /** Stable id: from `getRowId`, else the row's index in `rowData`. */
  readonly id: RowId;
  readonly kind: RowKind;
  /** The row's data. Undefined for group rows; the master row's data for detail rows. */
  data: TData | undefined;
  /** Index in `rowData`; -1 for group and detail rows. */
  readonly sourceIndex: number;
  /** Depth in the group tree, 0 at the top. */
  level: number;
  parent: RowNode<TData> | null;
  /** Group rows: the group's key as text ('' for blank values). */
  key?: string;
  /** Group rows: the raw value the group was made from. */
  keyValue?: unknown;
  /** Group rows: the column the group was made from. */
  groupColId?: string;
  /** Group rows: direct children (groups or data rows). */
  children?: RowNode<TData>[];
  /** Group rows: every data row under this group. */
  leafChildren?: RowNode<TData>[];
  /** Group rows: aggregated values by column id. */
  aggData?: Record<string, unknown>;
  /** Detail rows: the master row this detail belongs to. */
  master?: RowNode<TData>;
}

/* ------------------------------------------------------------------ */
/* Columns                                                             */
/* ------------------------------------------------------------------ */

export interface BaseParams<TData = any> {
  api: GridApi<TData>;
  context: any;
}

export interface CellParams<TData = any, TValue = any> extends BaseParams<TData> {
  value: TValue;
  data: TData | undefined;
  node: RowNode<TData>;
  column: Column<TData>;
  colDef: ColDef<TData, TValue>;
  /** Index among the rows currently displayed; -1 when the row is not displayed. */
  rowIndex: number;
}

export interface ValueGetterParams<TData = any> extends BaseParams<TData> {
  data: TData | undefined;
  node: RowNode<TData>;
  column: Column<TData>;
  colDef: ColDef<TData>;
  /** Reads another column's value for the same row. */
  getValue: (colId: string) => unknown;
}

export interface ValueFormatterParams<TData = any, TValue = any> extends BaseParams<TData> {
  value: TValue;
  data: TData | undefined;
  node: RowNode<TData>;
  column: Column<TData>;
  colDef: ColDef<TData, TValue>;
}

export interface ValueParserParams<TData = any, TValue = any> extends BaseParams<TData> {
  oldValue: TValue;
  newValue: unknown;
  data: TData | undefined;
  node: RowNode<TData>;
  column: Column<TData>;
  colDef: ColDef<TData, TValue>;
}

export interface ValueSetterParams<TData = any, TValue = any> extends BaseParams<TData> {
  oldValue: TValue;
  newValue: TValue;
  data: TData;
  node: RowNode<TData>;
  column: Column<TData>;
  colDef: ColDef<TData, TValue>;
}

export interface AggFuncParams<TData = any> extends BaseParams<TData> {
  /** Values of every data row under the group. */
  values: unknown[];
  column: Column<TData>;
  colDef: ColDef<TData>;
  node: RowNode<TData>;
}

export type AggFunc<TData = any> = (params: AggFuncParams<TData>) => unknown;

export type Comparator<TData = any, TValue = any> = (
  a: TValue,
  b: TValue,
  nodeA: RowNode<TData>,
  nodeB: RowNode<TData>,
  isDescending: boolean
) => number;

export interface CustomFilter<TData = any> {
  /** Returns true when the row passes. `model` is whatever was set for the column. */
  doesFilterPass: (params: {
    value: unknown;
    model: unknown;
    data: TData | undefined;
    node: RowNode<TData>;
  }) => boolean;
}

export interface FilterParams {
  /** Text filter: match case. Default false. */
  caseSensitive?: boolean;
  /** Text and number filters: wait this long after typing before filtering. Default 250. */
  debounceMs?: number;
  /** Set filter: the values to list, in place of the values found in the rows. */
  values?: unknown[];
  /** Set filter: sort the listed values. Default true. */
  sortValues?: boolean;
  /** Reads the value to filter on, in place of the cell value. */
  filterValueGetter?: (params: ValueGetterParams) => unknown;
}

export interface ColDef<TData = any, TValue = any> {
  /** Unique id. Defaults to `field`. */
  colId?: string;
  /** Property of the row data to show. Dots reach into nested objects: `address.city`. */
  field?: string;
  headerName?: string;
  headerTooltip?: string;
  headerClass?: string;
  /** Names of entries in `columnTypes` to merge in, before this definition. */
  type?: string | string[];
  cellDataType?: CellDataType;

  width?: number;
  minWidth?: number;
  maxWidth?: number;
  /** Share of the free width this column takes. */
  flex?: number;
  hide?: boolean;
  pinned?: 'left' | 'right' | boolean | null;
  resizable?: boolean;
  /** Stops the user dragging this column to another position. */
  suppressMovable?: boolean;
  /** Hides the menu button in the header. */
  suppressHeaderMenuButton?: boolean;
  /** Keeps cell focus and range selection out of this column. */
  suppressNavigable?: boolean;

  sortable?: boolean;
  sort?: SortDirection | null;
  sortIndex?: number;
  comparator?: Comparator<TData, TValue>;

  filter?: boolean | BuiltInFilter | CustomFilter<TData>;
  filterParams?: FilterParams;
  floatingFilter?: boolean;
  /** Text this column contributes to the quick filter. */
  getQuickFilterText?: (params: CellParams<TData, TValue>) => string;

  valueGetter?: (params: ValueGetterParams<TData>) => TValue;
  valueFormatter?: (params: ValueFormatterParams<TData, TValue>) => string;
  valueParser?: (params: ValueParserParams<TData, TValue>) => TValue;
  /** Writes an edited value. Return true when the data changed. */
  valueSetter?: (params: ValueSetterParams<TData, TValue>) => boolean;

  editable?: boolean | ((params: CellParams<TData, TValue>) => boolean);
  /** A built-in editor name, or a component of the UI layer in use. */
  cellEditor?: unknown;
  cellEditorParams?: any;
  /** A component of the UI layer in use. */
  cellRenderer?: unknown;
  cellRendererParams?: any;

  align?: 'left' | 'center' | 'right';
  cellClass?: string | string[] | ((params: CellParams<TData, TValue>) => string | string[] | undefined);
  cellClassRules?: Record<string, (params: CellParams<TData, TValue>) => boolean>;
  cellStyle?:
    | Record<string, string | number>
    | ((params: CellParams<TData, TValue>) => Record<string, string | number> | undefined);
  tooltipField?: string;
  tooltipValueGetter?: (params: CellParams<TData, TValue>) => string | undefined;
  /** Number of columns this cell covers. */
  colSpan?: (params: CellParams<TData, TValue>) => number;

  /** Groups rows by this column. */
  rowGroup?: boolean;
  rowGroupIndex?: number;
  /** Lets the user group by this column from the column menu. Default true. */
  enableRowGroup?: boolean;
  aggFunc?: AggFuncName | AggFunc<TData> | null;

  /** Master/detail: shows the expand button in this column. Defaults to the first column. */
  showDetailToggle?: boolean;
}

export interface ColGroupDef<TData = any> {
  groupId?: string;
  headerName?: string;
  headerClass?: string;
  children: (ColDef<TData> | ColGroupDef<TData>)[];
}

/** A group header a column sits under. */
export interface ColumnGroup {
  groupId: string;
  headerName: string;
  headerClass?: string;
}

/** A column as displayed: its definition merged with defaults, plus its current layout. */
export interface Column<TData = any> {
  readonly colId: string;
  /** The definition after `defaultColDef` and `columnTypes` are merged in. */
  readonly def: ColDef<TData>;
  readonly headerName: string;
  readonly width: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly flex: number | null;
  readonly pinned: PinnedSide;
  /** Offset from the start of the column's section (left, centre or right). */
  readonly left: number;
  /** Index among all displayed columns. */
  readonly index: number;
  /** Group headers above this column, outermost first. */
  readonly groups: readonly ColumnGroup[];
  /** True for the column the grid adds to show row groups. */
  readonly isAutoGroup: boolean;
  /** True for the checkbox column the grid adds for row selection. */
  readonly isSelection: boolean;
}

export interface ColumnState {
  colId: string;
  width: number;
  flex: number | null;
  hide: boolean;
  pinned: PinnedSide;
}

export interface DisplayedColumns<TData = any> {
  all: Column<TData>[];
  left: Column<TData>[];
  center: Column<TData>[];
  right: Column<TData>[];
  leftWidth: number;
  centerWidth: number;
  rightWidth: number;
  totalWidth: number;
  byId: Map<string, Column<TData>>;
}

export interface HeaderGroupCell {
  key: string;
  /** Null for the empty cell above a column that has no group at this level. */
  group: ColumnGroup | null;
  colIds: string[];
  left: number;
  width: number;
}

export interface HeaderGroupRows {
  /** Number of group header rows. */
  depth: number;
  /** For each depth, the cells of each section. */
  left: HeaderGroupCell[][];
  center: HeaderGroupCell[][];
  right: HeaderGroupCell[][];
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export interface SortItem {
  colId: string;
  sort: SortDirection;
}

export interface CellPosition {
  rowIndex: number;
  colId: string;
}

/** A rectangle of cells. `start` is where the selection began; `end` is where it reaches now. */
export interface CellRange {
  startRow: number;
  endRow: number;
  startColId: string;
  endColId: string;
}

export interface EditingCell {
  rowId: RowId;
  colId: string;
  /** The key that started the edit, when typing started it. */
  initialKey: string | null;
}

export interface RangeSummary {
  cellCount: number;
  numberCount: number;
  sum: number;
  avg: number | null;
  min: number | null;
  max: number | null;
}

export interface RowSelectionOptions {
  mode: 'single' | 'multiple';
  /** Adds a checkbox column. Default true for 'multiple'. */
  checkboxes?: boolean;
  /** Adds a select-all checkbox to the header. Default true for 'multiple'. */
  headerCheckbox?: boolean;
  /** Select-all covers: every row, the filtered rows, or the current page. Default 'filtered'. */
  selectAll?: 'all' | 'filtered' | 'page';
  /** Clicking a row selects it. Default: true without checkboxes, false with them. */
  enableClickSelection?: boolean;
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

export type ChangeSource = 'edit' | 'paste' | 'fill' | 'clear' | 'api' | 'undo' | 'redo';

export interface CellValueChangedEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {
  oldValue: TValue;
  newValue: TValue;
  source: ChangeSource;
}

export interface CellEditRequestEvent<TData = any, TValue = any> extends CellValueChangedEvent<TData, TValue> {}

export interface CellClickedEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {
  event: unknown;
}

export interface RowClickedEvent<TData = any> extends BaseParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  rowIndex: number;
  event: unknown;
}

export interface GridReadyEvent<TData = any> extends BaseParams<TData> {}

export interface SortChangedEvent<TData = any> extends BaseParams<TData> {
  sortModel: SortItem[];
}

export interface FilterChangedEvent<TData = any> extends BaseParams<TData> {
  filterModel: FilterModel;
  quickFilterText: string;
}

export interface SelectionChangedEvent<TData = any> extends BaseParams<TData> {
  selectedIds: RowId[];
}

export interface ColumnEvent<TData = any> extends BaseParams<TData> {
  colId: string | null;
  columnState: ColumnState[];
}

export interface ColumnResizedEvent<TData = any> extends ColumnEvent<TData> {
  /** False while the user is still dragging. */
  finished: boolean;
}

export interface PaginationChangedEvent<TData = any> extends BaseParams<TData> {
  page: number;
  pageSize: number;
  pageCount: number;
}

export interface RowGroupOpenedEvent<TData = any> extends BaseParams<TData> {
  node: RowNode<TData>;
  expanded: boolean;
}

export interface CellFocusedEvent<TData = any> extends BaseParams<TData> {
  rowIndex: number | null;
  colId: string | null;
}

export interface RangeSelectionChangedEvent<TData = any> extends BaseParams<TData> {
  ranges: CellRange[];
}

export interface CellEditingEvent<TData = any, TValue = any> extends CellParams<TData, TValue> {}

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

export interface RowClassParams<TData = any> extends BaseParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  rowIndex: number;
}

export interface GridOptions<TData = any> {
  columnDefs: (ColDef<TData> | ColGroupDef<TData>)[];
  rowData?: TData[] | null;
  /** Merged into every column definition. */
  defaultColDef?: ColDef<TData>;
  /** Named partial definitions, used through `ColDef.type`. */
  columnTypes?: Record<string, ColDef<TData>>;
  /** Gives each row a stable id. Without it, rows are identified by their index. */
  getRowId?: (params: { data: TData; index: number }) => string | number;
  /** Anything; passed back in every callback. */
  context?: any;
  localeText?: Partial<LocaleText>;

  rowHeight?: number;
  headerHeight?: number;
  groupHeaderHeight?: number;
  floatingFilterHeight?: number;
  /**
   * Height of one row. Return undefined to use `rowHeight`, or `detailRowHeight` for a detail
   * row (`node.kind === 'detail'`, with the master row's data).
   */
  getRowHeight?: (params: { node: RowNode<TData>; data: TData | undefined }) => number | undefined;

  rowSelection?: 'single' | 'multiple' | RowSelectionOptions | null;
  isRowSelectable?: (node: RowNode<TData>) => boolean;
  /** Lets the user select ranges of cells, copy them and paste into them. */
  cellSelection?: boolean;
  /**
   * Adds a handle to the corner of the selected range. Dragging it copies the range's values over the
   * cells it passes; Ctrl+D copies the top row of the range down. Needs `cellSelection`.
   */
  fillHandle?: boolean;

  /** Order a header click cycles through. Default ['asc', 'desc', null]. */
  sortingOrder?: (SortDirection | null)[];
  suppressMultiSort?: boolean;

  quickFilterText?: string;
  isExternalFilterPresent?: () => boolean;
  doesExternalFilterPass?: (node: RowNode<TData>) => boolean;

  /** How many group levels open by default: 0 none, -1 all. */
  groupDefaultExpanded?: number;
  /** Merged into the column that shows the groups. */
  autoGroupColumnDef?: ColDef<TData>;
  /** Keeps a column visible while rows are grouped by it. Default false. */
  showGroupedColumns?: boolean;
  /** Shows the bar listing the columns rows are grouped by. */
  showGroupBar?: boolean;

  masterDetail?: boolean;
  isRowMaster?: (data: TData) => boolean;
  detailRowHeight?: number;

  pagination?: boolean;
  pageSize?: number;
  pageSizeOptions?: number[];

  singleClickEdit?: boolean;
  /**
   * Tab moves from cell to cell, as in a spreadsheet. Default true. Set false to have Tab leave
   * the cells, as it leaves any other control; Tab still moves on from a cell being edited.
   */
  tabToNextCell?: boolean;
  /** Commits the edit when focus leaves the cell. Default true. */
  stopEditingWhenCellsLoseFocus?: boolean;
  /** Leaves the data untouched on edit and fires `onCellEditRequest` instead. */
  readOnlyEdit?: boolean;
  /** Number of edits kept for undo. Default 50; 0 turns undo off. */
  undoRedoLimit?: number;

  getRowClass?: (params: RowClassParams<TData>) => string | string[] | undefined;
  rowClassRules?: Record<string, (params: RowClassParams<TData>) => boolean>;
  getRowStyle?: (params: RowClassParams<TData>) => Record<string, string | number> | undefined;

  /** Changes a value on its way to the clipboard. */
  processCellForClipboard?: (params: CellParams<TData>) => unknown;
  /** Changes a pasted value before it is parsed. */
  processCellFromClipboard?: (params: CellParams<TData>) => unknown;

  loading?: boolean;

  onGridReady?: (event: GridReadyEvent<TData>) => void;
  onSortChanged?: (event: SortChangedEvent<TData>) => void;
  onFilterChanged?: (event: FilterChangedEvent<TData>) => void;
  onSelectionChanged?: (event: SelectionChangedEvent<TData>) => void;
  onCellValueChanged?: (event: CellValueChangedEvent<TData>) => void;
  onCellEditRequest?: (event: CellEditRequestEvent<TData>) => void;
  onCellEditingStarted?: (event: CellEditingEvent<TData>) => void;
  onCellEditingStopped?: (event: CellEditingEvent<TData>) => void;
  onCellClicked?: (event: CellClickedEvent<TData>) => void;
  onCellDoubleClicked?: (event: CellClickedEvent<TData>) => void;
  onRowClicked?: (event: RowClickedEvent<TData>) => void;
  onRowDoubleClicked?: (event: RowClickedEvent<TData>) => void;
  onColumnResized?: (event: ColumnResizedEvent<TData>) => void;
  onColumnMoved?: (event: ColumnEvent<TData>) => void;
  onColumnPinned?: (event: ColumnEvent<TData>) => void;
  onColumnVisible?: (event: ColumnEvent<TData>) => void;
  onColumnRowGroupChanged?: (event: BaseParams<TData> & { rowGroupColumns: string[] }) => void;
  onPaginationChanged?: (event: PaginationChangedEvent<TData>) => void;
  onRowGroupOpened?: (event: RowGroupOpenedEvent<TData>) => void;
  onCellFocused?: (event: CellFocusedEvent<TData>) => void;
  onRangeSelectionChanged?: (event: RangeSelectionChangedEvent<TData>) => void;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

export interface CsvExportParams {
  fileName?: string;
  /** Column ids to export. Default: the displayed columns. */
  columnKeys?: string[];
  /** Export only the selected rows. */
  onlySelected?: boolean;
  /** Skip the header line. */
  skipHeader?: boolean;
  /** Leave group rows out. Default false. */
  skipGroups?: boolean;
  separator?: string;
  /** Export formatted text in place of raw values. Default true. */
  useFormatter?: boolean;
}

export interface RowTransaction<TData = any> {
  add?: TData[];
  /** Position to add at. Default: the end. */
  addIndex?: number;
  update?: TData[];
  remove?: TData[];
}

export type NavigationKey =
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'Tab';

export interface NavigateOptions {
  /** Extend the cell range in place of moving it (Shift). */
  extend?: boolean;
  /** Jump to the edge (Ctrl/Cmd). */
  toEdge?: boolean;
  /** Tab backwards (Shift+Tab). */
  backwards?: boolean;
  /** Rows in one page, for PageUp/PageDown. */
  pageRows?: number;
}

export interface GridApi<TData = any> {
  /* options */
  getOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K];
  getLocaleText(): LocaleText;

  /* columns */
  getColumn(colId: string): Column<TData> | null;
  getColumns(): Column<TData>[];
  getDisplayedColumns(): DisplayedColumns<TData>;
  getColumnState(): ColumnState[];
  applyColumnState(state: Partial<ColumnState>[], options?: { applyOrder?: boolean }): void;
  resetColumnState(): void;
  setColumnWidth(colId: string, width: number, finished?: boolean): void;
  setColumnPinned(colId: string, pinned: PinnedSide): void;
  setColumnVisible(colId: string, visible: boolean): void;
  moveColumn(colId: string, targetColId: string, position: 'before' | 'after'): void;
  autoSizeColumn(colId: string): void;
  autoSizeAllColumns(): void;

  /* sort */
  getSortModel(): SortItem[];
  setSortModel(model: SortItem[]): void;
  toggleSort(colId: string, multi?: boolean): void;

  /* filter */
  getFilterModel(): FilterModel;
  setFilterModel(model: FilterModel | null): void;
  getColumnFilter(colId: string): ColumnFilterModel | null;
  setColumnFilter(colId: string, model: ColumnFilterModel | null): void;
  isAnyFilterPresent(): boolean;
  getQuickFilter(): string;
  setQuickFilter(text: string): void;
  getSetFilterValues(colId: string): SetFilterValue[];
  /** Call when the result of `doesExternalFilterPass` may have changed. */
  onExternalFilterChanged(): void;

  /* rows */
  getRowNode(id: RowId | number): RowNode<TData> | null;
  getDisplayedRowCount(): number;
  getDisplayedRowAt(index: number): RowNode<TData> | null;
  getRowIndex(id: RowId): number;
  forEachNode(callback: (node: RowNode<TData>, index: number) => void): void;
  forEachNodeAfterFilter(callback: (node: RowNode<TData>, index: number) => void): void;
  forEachNodeAfterFilterAndSort(callback: (node: RowNode<TData>, index: number) => void): void;
  getValue(colId: string, node: RowNode<TData>): unknown;
  getFormattedValue(colId: string, node: RowNode<TData>): string;
  applyTransaction(transaction: RowTransaction<TData>): void;
  /** Re-reads cell values, and re-runs aggregation. */
  refreshCells(): void;
  /** Re-runs filtering, sorting and grouping. */
  refreshRowModel(): void;
  resetRowHeights(): void;

  /* row selection */
  getSelectedIds(): RowId[];
  getSelectedNodes(): RowNode<TData>[];
  getSelectedRows(): TData[];
  isRowSelected(id: RowId): boolean;
  setRowSelected(id: RowId, selected: boolean, clearOthers?: boolean): void;
  setSelectedIds(ids: Iterable<RowId | number>): void;
  selectAll(scope?: 'all' | 'filtered' | 'page'): void;
  deselectAll(): void;

  /* groups and details */
  getRowGroupColumns(): string[];
  setRowGroupColumns(colIds: string[]): void;
  addRowGroupColumn(colId: string): void;
  removeRowGroupColumn(colId: string): void;
  isGroupExpanded(node: RowNode<TData>): boolean;
  setGroupExpanded(node: RowNode<TData>, expanded: boolean): void;
  expandAll(): void;
  collapseAll(): void;
  isDetailExpanded(id: RowId): boolean;
  setDetailExpanded(id: RowId, expanded: boolean): void;

  /* pagination */
  getPage(): number;
  getPageSize(): number;
  getPageCount(): number;
  /** Number of rows across every page. */
  getPaginationRowCount(): number;
  setPage(page: number): void;
  setPageSize(pageSize: number): void;

  /* focus, ranges, clipboard */
  getFocusedCell(): CellPosition | null;
  setFocusedCell(rowIndex: number, colId: string): void;
  clearFocusedCell(): void;
  navigate(key: NavigationKey, options?: NavigateOptions): boolean;
  getCellRanges(): CellRange[];
  setCellRanges(ranges: CellRange[]): void;
  clearCellRanges(): void;
  getRangeSummary(): RangeSummary | null;
  getRangesAsText(): string;
  pasteText(text: string): void;
  clearRangeCells(): void;
  /**
   * Copies the selected range out to a cell above, below or beside it, repeating its values.
   * Only editable cells are changed. Needs exactly one selected range.
   */
  fillRangeTo(rowIndex: number, colId: string): void;
  /** Copies the top row of each selected range into the rows below it. */
  fillDown(): void;
  ensureIndexVisible(rowIndex: number): void;
  ensureColumnVisible(colId: string): void;

  /* editing */
  isCellEditable(node: RowNode<TData>, colId: string): boolean;
  getEditingCell(): EditingCell | null;
  startEditing(rowIndex: number, colId: string, initialKey?: string | null): boolean;
  stopEditing(cancel?: boolean): void;
  setCellValue(node: RowNode<TData>, colId: string, newValue: unknown, source?: ChangeSource): boolean;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  /* export */
  getDataAsCsv(params?: CsvExportParams): string;
  exportDataAsCsv(params?: CsvExportParams): void;
}
