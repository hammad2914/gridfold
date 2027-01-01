import {
  GROUP_COLUMN_ID,
  SELECTION_COLUMN_ID,
  type ColDef,
  type ColGroupDef,
  type Column,
  type ColumnGroup,
  type ColumnState,
  type DisplayedColumns,
  type HeaderGroupCell,
  type HeaderGroupRows,
  type PinnedSide,
} from './types';
import { clamp, humanize } from './utils';

export const DEFAULT_COLUMN_WIDTH = 160;
export const DEFAULT_MIN_WIDTH = 48;
const MAX_WIDTH = Number.MAX_SAFE_INTEGER;

/** A column definition with the defaults merged in; no layout yet. */
export interface ResolvedColumn<TData = any> {
  colId: string;
  def: ColDef<TData>;
  headerName: string;
  groups: ColumnGroup[];
  isAutoGroup: boolean;
  isSelection: boolean;
}

export interface ResolvedColumns<TData = any> {
  list: ResolvedColumn<TData>[];
  byId: Map<string, ResolvedColumn<TData>>;
}

export interface ResolveInput<TData = any> {
  columnDefs: (ColDef<TData> | ColGroupDef<TData>)[] | null | undefined;
  defaultColDef: ColDef<TData> | undefined;
  columnTypes: Record<string, ColDef<TData>> | undefined;
  autoGroupColumnDef: ColDef<TData> | undefined;
  /** Add the column that shows row groups. */
  groupColumn: boolean;
  /** Add the checkbox column. */
  selectionColumn: boolean;
  groupHeaderName: string;
}

function isGroupDef<TData>(def: ColDef<TData> | ColGroupDef<TData>): def is ColGroupDef<TData> {
  return Array.isArray((def as ColGroupDef<TData>).children);
}

/** The side a definition asks for. `true` is the side the columns start from. */
export function normalizePinned(pinned: ColDef['pinned'], rtl = false): PinnedSide {
  if (pinned === true) return rtl ? 'right' : 'left';
  return pinned === 'left' || pinned === 'right' ? pinned : null;
}

export function resolveColumnDefs<TData>(input: ResolveInput<TData>): ResolvedColumns<TData> {
  const list: ResolvedColumn<TData>[] = [];
  const byId = new Map<string, ResolvedColumn<TData>>();
  let anonymous = 0;
  let groupCounter = 0;

  const add = (column: ResolvedColumn<TData>) => {
    let id = column.colId;
    let n = 1;
    while (byId.has(id)) id = `${column.colId}_${n++}`;
    column.colId = id;
    byId.set(id, column);
    list.push(column);
  };

  if (input.selectionColumn) {
    add({
      colId: SELECTION_COLUMN_ID,
      def: {
        colId: SELECTION_COLUMN_ID,
        headerName: '',
        width: 44,
        minWidth: 44,
        maxWidth: 44,
        pinned: true,
        resizable: false,
        sortable: false,
        filter: false,
        editable: false,
        suppressMovable: true,
        suppressHeaderMenuButton: true,
        enableRowGroup: false,
      },
      headerName: '',
      groups: [],
      isAutoGroup: false,
      isSelection: true,
    });
  }

  if (input.groupColumn) {
    const def: ColDef<TData> = {
      headerName: input.groupHeaderName,
      width: 240,
      minWidth: 120,
      sortable: input.defaultColDef?.sortable,
      resizable: input.defaultColDef?.resizable,
      filter: false,
      editable: false,
      enableRowGroup: false,
      ...input.autoGroupColumnDef,
      colId: GROUP_COLUMN_ID,
    };
    add({
      colId: GROUP_COLUMN_ID,
      def,
      headerName: def.headerName ?? input.groupHeaderName,
      groups: [],
      isAutoGroup: true,
      isSelection: false,
    });
  }

  const walk = (defs: (ColDef<TData> | ColGroupDef<TData>)[], groups: ColumnGroup[]) => {
    for (const def of defs) {
      if (isGroupDef(def)) {
        const group: ColumnGroup = {
          groupId: def.groupId ?? `group_${groupCounter++}`,
          headerName: def.headerName ?? '',
          headerClass: def.headerClass,
        };
        walk(def.children, [...groups, group]);
        continue;
      }
      let merged: ColDef<TData> = { ...input.defaultColDef };
      const types = def.type ? (Array.isArray(def.type) ? def.type : [def.type]) : [];
      for (const type of types) {
        const typeDef = input.columnTypes?.[type];
        if (typeDef) merged = { ...merged, ...typeDef };
      }
      merged = { ...merged, ...def };
      const colId = merged.colId ?? merged.field ?? `col_${anonymous++}`;
      add({
        colId,
        def: merged,
        headerName: merged.headerName ?? (merged.field ? humanize(merged.field) : ''),
        groups,
        isAutoGroup: false,
        isSelection: false,
      });
    }
  };
  walk(input.columnDefs ?? [], []);

  return { list, byId };
}

function minWidthOf(def: ColDef): number {
  return def.minWidth ?? DEFAULT_MIN_WIDTH;
}

function maxWidthOf(def: ColDef): number {
  return def.maxWidth ?? MAX_WIDTH;
}

export function stateFromDef(column: ResolvedColumn, rtl = false): ColumnState {
  const def = column.def;
  const flex = def.flex != null && def.flex > 0 ? def.flex : null;
  return {
    colId: column.colId,
    width: clamp(def.width ?? DEFAULT_COLUMN_WIDTH, minWidthOf(def), maxWidthOf(def)),
    flex,
    hide: !!def.hide,
    pinned: normalizePinned(def.pinned, rtl),
  };
}

/**
 * Carries the user's column state over to a new set of definitions.
 * A column keeps its width, position, pinning and visibility, unless the definition itself
 * changed that property; new columns land next to the column that precedes them in the definitions.
 */
export function reconcileColumnState(
  previousState: ColumnState[],
  previous: ResolvedColumns | null,
  next: ResolvedColumns,
  rtl = false
): ColumnState[] {
  const previousById = new Map(previousState.map((s) => [s.colId, s]));
  const result: ColumnState[] = [];

  for (const state of previousState) {
    const column = next.byId.get(state.colId);
    if (!column) continue;
    const before = previous?.byId.get(state.colId)?.def;
    const after = column.def;
    const merged: ColumnState = { ...state };
    if (before) {
      if (before.width !== after.width && after.width != null) merged.width = after.width;
      if (before.flex !== after.flex) merged.flex = after.flex != null && after.flex > 0 ? after.flex : null;
      if (before.hide !== after.hide) merged.hide = !!after.hide;
      if (before.pinned !== after.pinned) merged.pinned = normalizePinned(after.pinned, rtl);
    }
    merged.width = clamp(merged.width, minWidthOf(after), maxWidthOf(after));
    result.push(merged);
  }

  // Insert the new columns after their nearest earlier neighbour in definition order.
  let lastSeen: string | null = null;
  for (const column of next.list) {
    if (!previousById.has(column.colId)) {
      const state = stateFromDef(column, rtl);
      const at = lastSeen === null ? -1 : result.findIndex((s) => s.colId === lastSeen);
      result.splice(at + 1, 0, state);
    }
    lastSeen = column.colId;
  }
  return result;
}

interface Sized {
  column: ResolvedColumn;
  state: ColumnState;
  width: number;
}

/** Shares the free width between the flex columns, within their min and max. */
function applyFlex(items: Sized[], viewportWidth: number): void {
  const flexItems = items.filter((item) => item.state.flex !== null);
  if (flexItems.length === 0 || viewportWidth <= 0) return;

  let free = viewportWidth;
  for (const item of items) if (item.state.flex === null) free -= item.width;

  let open = flexItems.slice();
  // A column that hits its min or max leaves the pool, and the rest share again.
  for (let pass = 0; pass < flexItems.length + 1 && open.length > 0; pass++) {
    const totalFlex = open.reduce((sum, item) => sum + (item.state.flex ?? 0), 0);
    let violated = false;
    for (const item of open) {
      const ideal = (free * (item.state.flex ?? 0)) / totalFlex;
      const min = minWidthOf(item.column.def);
      const max = maxWidthOf(item.column.def);
      if (ideal < min || ideal > max) {
        item.width = ideal < min ? min : max;
        free -= item.width;
        open = open.filter((other) => other !== item);
        violated = true;
        break;
      }
    }
    if (violated) continue;
    let used = 0;
    open.forEach((item, i) => {
      const ideal = (free * (item.state.flex ?? 0)) / totalFlex;
      item.width = i === open.length - 1 ? Math.max(0, Math.round(free - used)) : Math.floor(ideal);
      used += item.width;
    });
    break;
  }
}

function sameColumn(a: Column, b: Column): boolean {
  return (
    a.def === b.def &&
    a.width === b.width &&
    a.left === b.left &&
    a.index === b.index &&
    a.pinned === b.pinned &&
    a.flex === b.flex &&
    a.groups === b.groups &&
    a.headerName === b.headerName
  );
}

export function makeColumn<TData>(
  column: ResolvedColumn<TData>,
  state: ColumnState,
  width: number,
  left: number,
  index: number
): Column<TData> {
  return {
    colId: column.colId,
    def: column.def,
    headerName: column.headerName,
    width,
    minWidth: minWidthOf(column.def),
    maxWidth: maxWidthOf(column.def),
    flex: state.flex,
    pinned: state.pinned,
    left,
    index,
    groups: column.groups,
    isAutoGroup: column.isAutoGroup,
    isSelection: column.isSelection,
  };
}

/**
 * Lays out the visible columns. Column objects are reused from `previous` when nothing about
 * them changed, so a view can skip the columns that stayed the same.
 */
export function computeDisplayedColumns<TData>(
  resolved: ResolvedColumns<TData>,
  state: ColumnState[],
  viewportWidth: number,
  hidden: ReadonlySet<string>,
  previous: DisplayedColumns<TData> | null,
  rtl = false
): DisplayedColumns<TData> {
  const items: Sized[] = [];
  for (const s of state) {
    const column = resolved.byId.get(s.colId);
    if (!column || s.hide || hidden.has(s.colId)) continue;
    items.push({ column, state: s, width: s.width });
  }
  applyFlex(items, viewportWidth);

  const sections: Record<'left' | 'center' | 'right', Sized[]> = { left: [], center: [], right: [] };
  for (const item of items) sections[item.state.pinned ?? 'center'].push(item);

  const byId = new Map<string, Column<TData>>();
  let index = 0;
  const build = (list: Sized[]): { columns: Column<TData>[]; width: number } => {
    let left = 0;
    const columns = list.map((item) => {
      let column = makeColumn<TData>(item.column, item.state, item.width, left, index++);
      const old = previous?.byId.get(column.colId);
      if (old && sameColumn(old, column)) column = old;
      left += item.width;
      byId.set(column.colId, column);
      return column;
    });
    return { columns, width: left };
  };

  // In reading order, which is also the order of the indexes.
  const start = build(rtl ? sections.right : sections.left);
  const center = build(sections.center);
  const end = build(rtl ? sections.left : sections.right);
  const [left, right] = rtl ? [end, start] : [start, end];

  return {
    rtl,
    all: [...start.columns, ...center.columns, ...end.columns],
    left: left.columns,
    center: center.columns,
    right: right.columns,
    leftWidth: left.width,
    centerWidth: center.width,
    rightWidth: right.width,
    totalWidth: left.width + center.width + right.width,
    byId,
  };
}

function groupRowsOf(columns: Column[], depth: number): HeaderGroupCell[][] {
  const rows: HeaderGroupCell[][] = [];
  for (let level = 0; level < depth; level++) {
    const cells: HeaderGroupCell[] = [];
    let current: HeaderGroupCell | null = null;
    for (const column of columns) {
      const group = column.groups[level] ?? null;
      if (group === null) {
        current = null;
        continue;
      }
      // Neighbours under the same group share one cell; a column moved away splits the group.
      if (current && current.group === group) {
        current.colIds.push(column.colId);
        current.width += column.width;
      } else {
        current = {
          key: `${group.groupId}:${column.colId}`,
          group,
          colIds: [column.colId],
          left: column.left,
          width: column.width,
        };
        cells.push(current);
      }
    }
    rows.push(cells);
  }
  return rows;
}

export function computeHeaderGroups(displayed: DisplayedColumns): HeaderGroupRows {
  let depth = 0;
  for (const column of displayed.all) depth = Math.max(depth, column.groups.length);
  return {
    depth,
    left: groupRowsOf(displayed.left, depth),
    center: groupRowsOf(displayed.center, depth),
    right: groupRowsOf(displayed.right, depth),
  };
}
