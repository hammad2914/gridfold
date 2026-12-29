import { formatText, type Column, type DisplayedColumns, type GridStore, type HeaderGroupCell, type SortDirection } from '@opengrid/core';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { cx, useIsomorphicLayoutEffect, type PopoverRequest } from './context';
import { alignOf } from './editors';
import { filterKindOf, FloatingFilter } from './filters';
import { ArrowDownIcon, ArrowUpIcon, FilterIcon, MenuIcon } from './icons';

export interface HeaderMetrics {
  /** Number of group header rows. */
  depth: number;
  groupHeight: number;
  labelHeight: number;
  /** 0 when no column has a floating filter. */
  floatingHeight: number;
  total: number;
}

interface DropTarget {
  colId: string;
  position: 'before' | 'after';
  /** Where the indicator line goes, from the header's left edge. */
  x: number;
}

interface DragState {
  colId: string;
  label: string;
  x: number;
  y: number;
  target: DropTarget | null;
}

/* ------------------------------------------------------------------ */
/* One column header                                                   */
/* ------------------------------------------------------------------ */

interface HeaderCellProps {
  store: GridStore;
  column: Column;
  top: number;
  height: number;
  sort: SortDirection | null;
  /** Position in a multi-column sort, 1-based; 0 when the grid is sorted by one column or none. */
  sortOrder: number;
  filterActive: boolean;
  menuOpen: boolean;
  filterOpen: boolean;
  tabbable: boolean;
  dragging: boolean;
  selectAllState: 'all' | 'some' | 'none' | null;
  onLabelClick: (column: Column, multi: boolean) => void;
  onMoveStart: (column: Column, event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeStart: (column: Column, event: ReactPointerEvent<HTMLDivElement>) => void;
  onPopover: (request: PopoverRequest) => void;
  onFocusColumn: (colId: string) => void;
}

function SelectAllCheckbox({ store, state }: { store: GridStore; state: 'all' | 'some' | 'none' }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'some';
  }, [state]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="og-checkbox"
      checked={state === 'all'}
      aria-label={store.getLocaleText().selectAllRows}
      onChange={() => {
        if (state === 'all') store.deselectAll(store.getSelectionSettings()?.selectAll);
        else store.selectAll();
      }}
    />
  );
}

const HeaderCell = memo(function HeaderCell(props: HeaderCellProps): ReactElement {
  const { store, column, sort } = props;
  const def = column.def;
  const text = store.getLocaleText();
  const sortable = def.sortable !== false && !column.isSelection;
  const hasFilter = filterKindOf(def) !== null && filterKindOf(def) !== 'custom';
  const showMenu = !def.suppressHeaderMenuButton && !column.isSelection;
  const resizable = def.resizable !== false;

  const label: ReactNode = (
    <>
      <span className="og-header-text">{column.headerName}</span>
      {sort && (
        <span className="og-sort">
          {sort === 'asc' ? <ArrowUpIcon /> : <ArrowDownIcon />}
          {props.sortOrder > 0 && <span className="og-sort-order">{props.sortOrder}</span>}
        </span>
      )}
    </>
  );

  return (
    <div
      role="columnheader"
      className={cx(
        'og-header-cell og-header-leaf',
        `og-align-${alignOf(def)}`,
        def.headerClass,
        sort && 'og-header-sorted',
        props.dragging && 'og-header-dragging',
        column.isSelection && 'og-header-selection'
      )}
      style={{ left: column.left, width: column.width, top: props.top, height: props.height }}
      aria-colindex={column.index + 1}
      aria-sort={sortable ? (sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none') : undefined}
      data-col-id={column.colId}
      title={def.headerTooltip}
      onPointerDown={(e) => props.onMoveStart(column, e)}
    >
      {column.isSelection ? (
        props.selectAllState && <SelectAllCheckbox store={store} state={props.selectAllState} />
      ) : sortable ? (
        <button
          type="button"
          className="og-header-label"
          tabIndex={props.tabbable ? 0 : -1}
          onFocus={() => props.onFocusColumn(column.colId)}
          onClick={(e) => props.onLabelClick(column, e.shiftKey || e.ctrlKey || e.metaKey)}
        >
          {label}
        </button>
      ) : (
        // Pressing it does nothing, so it is not a button. It still takes focus, because it is
        // the way to this column's menu and filter from the keyboard.
        <span
          className="og-header-label"
          tabIndex={props.tabbable ? 0 : -1}
          onFocus={() => props.onFocusColumn(column.colId)}
        >
          {label}
        </span>
      )}

      {(hasFilter || showMenu) && (
        <span className="og-header-actions">
          {hasFilter && (
            <button
              type="button"
              className={cx(
                'og-icon-button og-header-button',
                props.filterActive && 'og-header-button-active',
                props.filterOpen && 'og-header-button-open'
              )}
              tabIndex={-1}
              aria-label={formatText(text.filterFor, { column: column.headerName })}
              aria-haspopup="dialog"
              aria-expanded={props.filterOpen}
              onClick={(e) =>
                props.onPopover({ kind: 'filter', colId: column.colId, anchor: e.currentTarget.parentElement!.parentElement! })
              }
            >
              <FilterIcon />
            </button>
          )}
          {showMenu && (
            <button
              type="button"
              className={cx('og-icon-button og-header-button', props.menuOpen && 'og-header-button-open')}
              tabIndex={-1}
              aria-label={formatText(text.columnMenuFor, { column: column.headerName })}
              aria-haspopup="dialog"
              aria-expanded={props.menuOpen}
              onClick={(e) =>
                props.onPopover({ kind: 'menu', colId: column.colId, anchor: e.currentTarget.parentElement!.parentElement! })
              }
            >
              <MenuIcon />
            </button>
          )}
        </span>
      )}

      {resizable && (
        <div
          className={cx('og-resize-handle', column.pinned === 'right' && 'og-resize-handle-start')}
          onPointerDown={(e) => props.onResizeStart(column, e)}
          onDoubleClick={() => store.autoSizeColumn(column.colId)}
        />
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */

interface HeaderProps {
  store: GridStore;
  metrics: HeaderMetrics;
  colStart: number;
  colEnd: number;
  rootRef: RefObject<HTMLDivElement | null>;
  viewportRef: RefObject<HTMLDivElement | null>;
  popover: PopoverRequest | null;
  onPopover: (request: PopoverRequest) => void;
  requestCellFocus: () => void;
}

export function Header(props: HeaderProps): ReactElement {
  const { store, metrics, rootRef, viewportRef } = props;
  const headerRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [activeColId, setActiveColId] = useState<string | null>(null);

  const displayed: DisplayedColumns = store.getDisplayedColumns();
  const groups = store.getHeaderGroups();
  const sortModel = store.getSortModel();
  const settings = store.getSelectionSettings();
  const selectAllState = settings?.headerCheckbox ? store.getSelectAllState() : null;

  // The header that last had focus stays drawn when its column scrolls out of view, as the
  // focused cell does, so focus is never dropped by scrolling.
  const centerColumns = displayed.center.slice(props.colStart, props.colEnd + 1);
  const active = activeColId !== null ? displayed.byId.get(activeColId) : undefined;
  if (active && active.pinned === null && !centerColumns.includes(active)) centerColumns.push(active);

  // One header label is in the tab order; the arrow keys reach the others. It is always one that is drawn.
  const tabbableColId = active
    ? active.colId
    : ([...displayed.left, ...centerColumns, ...displayed.right].find((c) => !c.isSelection)?.colId ?? null);

  // Set by the arrow keys: the header to focus once it has been drawn.
  const pendingFocus = useRef<string | null>(null);
  useIsomorphicLayoutEffect(() => {
    const colId = pendingFocus.current;
    if (colId === null) return;
    pendingFocus.current = null;
    Array.from(headerRef.current?.querySelectorAll<HTMLElement>('.og-header-leaf') ?? [])
      .find((cell) => cell.dataset.colId === colId)
      ?.querySelector<HTMLElement>('.og-header-label')
      ?.focus({ preventScroll: true });
  });

  /* ---------------- sorting ---------------- */

  // These handlers only touch the store and refs, so they keep one identity and the
  // header cells can skip drawing when nothing about them changed.
  const onLabelClick = useCallback(
    (column: Column, multi: boolean) => {
      if (suppressClick.current) return;
      store.toggleSort(column.colId, multi);
    },
    [store]
  );

  /* ---------------- resizing ---------------- */

  const onResizeStart = useCallback((column: Column, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = column.width;
    // A column pinned right grows towards the left, so its handle is on its left edge.
    const direction = column.pinned === 'right' ? -1 : 1;
    const root = rootRef.current;
    handle.setPointerCapture(event.pointerId);
    root?.classList.add('og-resizing');

    const widthAt = (e: PointerEvent) => startWidth + direction * (e.clientX - startX);
    const onMove = (e: PointerEvent) => store.setColumnWidth(column.colId, widthAt(e), false);
    const onEnd = (e: PointerEvent) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      root?.classList.remove('og-resizing');
      store.setColumnWidth(column.colId, widthAt(e), true);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }, [store, rootRef]);

  /* ---------------- moving ---------------- */

  const findDropTarget = useCallback((clientX: number, movingColId: string): DropTarget | null => {
    const header = headerRef.current;
    if (!header) return null;
    const headerLeft = header.getBoundingClientRect().left;
    const cells = Array.from(header.querySelectorAll<HTMLElement>('.og-header-leaf'));
    let best: { cell: HTMLElement; rect: DOMRect; distance: number } | null = null;
    for (const cell of cells) {
      if (cell.classList.contains('og-header-selection')) continue;
      const rect = cell.getBoundingClientRect();
      const distance = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      if (!best || distance < best.distance) best = { cell, rect, distance };
    }
    if (!best) return null;
    const colId = best.cell.dataset.colId!;
    if (colId === movingColId) return null;
    const position = clientX < best.rect.left + best.rect.width / 2 ? 'before' : 'after';
    return { colId, position, x: (position === 'before' ? best.rect.left : best.rect.right) - headerLeft };
  }, []);

  const onMoveStart = useCallback((column: Column, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || column.def.suppressMovable || column.isSelection) return;
    const target = event.target as HTMLElement;
    if (target.closest('.og-resize-handle, .og-header-actions, input')) return;

    const start = { x: event.clientX, y: event.clientY };
    let active = false;
    let latest: DropTarget | null = null;

    const onMove = (e: PointerEvent) => {
      if (!active) {
        // A press that barely moves is a click, which sorts.
        if (Math.abs(e.clientX - start.x) < 5 && Math.abs(e.clientY - start.y) < 5) return;
        active = true;
        suppressClick.current = true;
      }
      const viewport = viewportRef.current;
      if (viewport) {
        const rect = viewport.getBoundingClientRect();
        const d = store.getDisplayedColumns();
        if (e.clientX < rect.left + d.leftWidth + 32) viewport.scrollLeft -= 16;
        else if (e.clientX > rect.right - d.rightWidth - 32) viewport.scrollLeft += 16;
      }
      latest = findDropTarget(e.clientX, column.colId);
      setDrag({ colId: column.colId, label: column.headerName, x: e.clientX, y: e.clientY, target: latest });
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (!active) return;
      if (latest) store.moveColumn(column.colId, latest.colId, latest.position);
      setDrag(null);
      // The click that ends the drag arrives after this; let it pass before sorting works again.
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }, [store, viewportRef, findDropTarget]);

  /* ---------------- keyboard ---------------- */

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (!target.classList.contains('og-header-label')) return;
    const cell = target.closest<HTMLElement>('.og-header-leaf');
    const colId = cell?.dataset.colId;
    if (!cell || !colId) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // The neighbour may not be drawn yet, so it is found among the columns, not in the page.
      const columns = displayed.all.filter((c) => !c.isSelection);
      const next = columns[columns.findIndex((c) => c.colId === colId) + (event.key === 'ArrowRight' ? 1 : -1)];
      if (next) {
        event.preventDefault();
        store.ensureColumnVisible(next.colId);
        pendingFocus.current = next.colId;
        setActiveColId(next.colId);
      }
    } else if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      props.onPopover({ kind: 'menu', colId, anchor: cell });
    } else if (event.key === 'ArrowDown') {
      if (store.getDisplayedRowCount() === 0) return;
      event.preventDefault();
      store.setFocusedCell(0, colId);
      store.ensureIndexVisible(0);
      props.requestCellFocus();
    }
  };

  /* ---------------- drawing ---------------- */

  const labelTop = (column: Column) => column.groups.length * metrics.groupHeight;
  const labelHeight = (column: Column) =>
    (metrics.depth - column.groups.length) * metrics.groupHeight + metrics.labelHeight;

  const renderLeaf = (column: Column): ReactElement => {
    const sortIndex = sortModel.findIndex((item) => item.colId === column.colId);
    return (
      <HeaderCell
        key={column.colId}
        store={store}
        column={column}
        top={labelTop(column)}
        height={labelHeight(column)}
        sort={sortIndex === -1 ? null : sortModel[sortIndex]!.sort}
        sortOrder={sortModel.length > 1 && sortIndex !== -1 ? sortIndex + 1 : 0}
        filterActive={store.isColumnFilterActive(column.colId)}
        menuOpen={props.popover?.kind === 'menu' && props.popover.colId === column.colId}
        filterOpen={props.popover?.kind === 'filter' && props.popover.colId === column.colId}
        tabbable={tabbableColId === column.colId}
        dragging={drag?.colId === column.colId}
        selectAllState={column.isSelection ? selectAllState : null}
        onLabelClick={onLabelClick}
        onMoveStart={onMoveStart}
        onResizeStart={onResizeStart}
        onPopover={props.onPopover}
        onFocusColumn={setActiveColId}
      />
    );
  };

  const renderGroups = (rows: HeaderGroupCell[][]): ReactNode =>
    rows.map((cells, level) =>
      cells.map((cell) => (
        <div
          key={cell.key}
          role="columnheader"
          className={cx('og-header-cell og-header-group', cell.group?.headerClass)}
          aria-colspan={cell.colIds.length}
          style={{ left: cell.left, width: cell.width, top: level * metrics.groupHeight, height: metrics.groupHeight }}
        >
          <span className="og-header-text">{cell.group?.headerName}</span>
        </div>
      ))
    );

  const labelsHeight = metrics.depth * metrics.groupHeight + metrics.labelHeight;

  const renderFloating = (columns: Column[]): ReactNode =>
    columns.map((column) => (
      <div
        key={column.colId}
        className="og-floating-cell"
        style={{ left: column.left, width: column.width }}
        data-col-id={column.colId}
      >
        {column.def.floatingFilter && (
          <FloatingFilter
            store={store}
            column={column}
            onOpen={(anchor) => props.onPopover({ kind: 'filter', colId: column.colId, anchor })}
          />
        )}
      </div>
    ));

  const section = (
    side: 'left' | 'center' | 'right',
    width: number,
    children: ReactNode
  ): ReactNode => {
    if (side !== 'center' && width === 0) return null;
    return (
      <div className={side === 'center' ? 'og-center' : `og-pinned og-pinned-${side}`} style={{ width }}>
        {children}
      </div>
    );
  };

  return (
    <div ref={headerRef} className="og-header" role="rowgroup" style={{ height: metrics.total }} onKeyDown={onKeyDown}>
      <div className="og-header-row" role="row" aria-rowindex={1} style={{ height: labelsHeight }}>
        {section('left', displayed.leftWidth, [renderGroups(groups.left), displayed.left.map(renderLeaf)])}
        {section('center', displayed.centerWidth, [renderGroups(groups.center), centerColumns.map(renderLeaf)])}
        {section('right', displayed.rightWidth, [renderGroups(groups.right), displayed.right.map(renderLeaf)])}
      </div>
      {metrics.floatingHeight > 0 && (
        <div className="og-header-row og-floating-row" role="presentation" style={{ height: metrics.floatingHeight }}>
          {section('left', displayed.leftWidth, renderFloating(displayed.left))}
          {section('center', displayed.centerWidth, renderFloating(centerColumns))}
          {section('right', displayed.rightWidth, renderFloating(displayed.right))}
        </div>
      )}
      {drag?.target && <div className="og-drop-indicator" style={{ left: drag.target.x }} />}
      {drag && (
        <div className="og-drag-ghost" style={{ left: drag.x + 12, top: drag.y + 14 }}>
          {drag.label}
        </div>
      )}
    </div>
  );
}
