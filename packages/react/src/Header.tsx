import { formatText, type Column, type DisplayedColumns, type GridStore, type HeaderGroupCell, type SortDirection } from '@gridfold/core';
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
import { sectionsOf } from './direction';
import { alignClass } from './editors';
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
  rtl: boolean;
  dragging: boolean;
  selectAllState: 'all' | 'some' | 'none' | null;
  onLabelClick: (column: Column, multi: boolean) => void;
  onMoveStart: (column: Column, event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeStart: (column: Column, event: ReactPointerEvent<HTMLDivElement>) => void;
  onPopover: (request: PopoverRequest) => void;
  onFocusColumn: (colId: string) => void;
}

/** A column pinned where lines end grows towards their start, so its handle is on that edge. */
function growsBackwards(column: Column, rtl: boolean): boolean {
  return column.pinned === (rtl ? 'left' : 'right');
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
      className="gf-checkbox"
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
      <span className="gf-header-text" dir={props.rtl ? 'auto' : undefined}>
        {column.headerName}
      </span>
      {sort && (
        <span className="gf-sort">
          {sort === 'asc' ? <ArrowUpIcon /> : <ArrowDownIcon />}
          {props.sortOrder > 0 && <span className="gf-sort-order">{props.sortOrder}</span>}
        </span>
      )}
    </>
  );

  return (
    <div
      role="columnheader"
      className={cx(
        'gf-header-cell gf-header-leaf',
        alignClass(def, props.rtl),
        def.headerClass,
        sort && 'gf-header-sorted',
        props.dragging && 'gf-header-dragging',
        column.isSelection && 'gf-header-selection'
      )}
      style={{ insetInlineStart: column.left, width: column.width, top: props.top, height: props.height }}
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
          className="gf-header-label"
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
          className="gf-header-label"
          tabIndex={props.tabbable ? 0 : -1}
          onFocus={() => props.onFocusColumn(column.colId)}
        >
          {label}
        </span>
      )}

      {(hasFilter || showMenu) && (
        <span className="gf-header-actions">
          {hasFilter && (
            <button
              type="button"
              className={cx(
                'gf-icon-button gf-header-button',
                props.filterActive && 'gf-header-button-active',
                props.filterOpen && 'gf-header-button-open'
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
              className={cx('gf-icon-button gf-header-button', props.menuOpen && 'gf-header-button-open')}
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
          className={cx('gf-resize-handle', growsBackwards(column, props.rtl) && 'gf-resize-handle-start')}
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
  const { rtl } = displayed;
  const sections = sectionsOf(displayed);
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
    : (sections.flatMap((s) => (s.side ? s.columns : centerColumns)).find((c) => !c.isSelection)?.colId ?? null);

  // Set by the arrow keys: the header to focus once it has been drawn.
  const pendingFocus = useRef<string | null>(null);
  useIsomorphicLayoutEffect(() => {
    const colId = pendingFocus.current;
    if (colId === null) return;
    pendingFocus.current = null;
    Array.from(headerRef.current?.querySelectorAll<HTMLElement>('.gf-header-leaf') ?? [])
      .find((cell) => cell.dataset.colId === colId)
      ?.querySelector<HTMLElement>('.gf-header-label')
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
    // Towards the left is wider when the columns run that way, or when the column grows backwards, not both.
    const direction = growsBackwards(column, rtl) !== rtl ? -1 : 1;
    const root = rootRef.current;
    handle.setPointerCapture(event.pointerId);
    root?.classList.add('gf-resizing');

    const widthAt = (e: PointerEvent) => startWidth + direction * (e.clientX - startX);
    const onMove = (e: PointerEvent) => store.setColumnWidth(column.colId, widthAt(e), false);
    const onEnd = (e: PointerEvent) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      root?.classList.remove('gf-resizing');
      store.setColumnWidth(column.colId, widthAt(e), true);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }, [store, rootRef, rtl]);

  /* ---------------- moving ---------------- */

  const findDropTarget = useCallback((clientX: number, movingColId: string): DropTarget | null => {
    const header = headerRef.current;
    if (!header) return null;
    const headerLeft = header.getBoundingClientRect().left;
    const cells = Array.from(header.querySelectorAll<HTMLElement>('.gf-header-leaf'));
    let best: { cell: HTMLElement; rect: DOMRect; distance: number } | null = null;
    for (const cell of cells) {
      if (cell.classList.contains('gf-header-selection')) continue;
      const rect = cell.getBoundingClientRect();
      const distance = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
      if (!best || distance < best.distance) best = { cell, rect, distance };
    }
    if (!best) return null;
    const colId = best.cell.dataset.colId!;
    if (colId === movingColId) return null;
    const onLeft = clientX < best.rect.left + best.rect.width / 2;
    return {
      colId,
      position: onLeft !== rtl ? 'before' : 'after',
      x: (onLeft ? best.rect.left : best.rect.right) - headerLeft,
    };
  }, [rtl]);

  const onMoveStart = useCallback((column: Column, event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || column.def.suppressMovable || column.isSelection) return;
    const target = event.target as HTMLElement;
    if (target.closest('.gf-resize-handle, .gf-header-actions, input')) return;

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
        // The part that shows cells, without the scrollbar, which can be on either side.
        const left = viewport.getBoundingClientRect().left + viewport.clientLeft;
        const d = store.getDisplayedColumns();
        if (e.clientX < left + d.leftWidth + 32) viewport.scrollLeft -= 16;
        else if (e.clientX > left + viewport.clientWidth - d.rightWidth - 32) viewport.scrollLeft += 16;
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
    if (!target.classList.contains('gf-header-label')) return;
    const cell = target.closest<HTMLElement>('.gf-header-leaf');
    const colId = cell?.dataset.colId;
    if (!cell || !colId) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // The neighbour may not be drawn yet, so it is found among the columns, not in the page.
      const columns = displayed.all.filter((c) => !c.isSelection);
      const next = columns[columns.findIndex((c) => c.colId === colId) + ((event.key === 'ArrowRight') !== rtl ? 1 : -1)];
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
        rtl={rtl}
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
          className={cx('gf-header-cell gf-header-group', cell.group?.headerClass)}
          aria-colspan={cell.colIds.length}
          style={{ insetInlineStart: cell.left, width: cell.width, top: level * metrics.groupHeight, height: metrics.groupHeight }}
        >
          <span className="gf-header-text">
            {rtl ? <bdi>{cell.group?.headerName}</bdi> : cell.group?.headerName}
          </span>
        </div>
      ))
    );

  const labelsHeight = metrics.depth * metrics.groupHeight + metrics.labelHeight;

  const renderFloating = (columns: Column[]): ReactNode =>
    columns.map((column) => (
      <div
        key={column.colId}
        className="gf-floating-cell"
        style={{ insetInlineStart: column.left, width: column.width }}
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

  return (
    <div ref={headerRef} className="gf-header" role="rowgroup" style={{ height: metrics.total }} onKeyDown={onKeyDown}>
      <div className="gf-header-row" role="row" aria-rowindex={1} style={{ height: labelsHeight }}>
        {sections.map(({ side, columns, width, className }) => (
          <div key={side ?? 'center'} className={className} style={{ width }}>
            {renderGroups(groups[side ?? 'center'])}
            {(side ? columns : centerColumns).map(renderLeaf)}
          </div>
        ))}
      </div>
      {metrics.floatingHeight > 0 && (
        <div className="gf-header-row gf-floating-row" role="presentation" style={{ height: metrics.floatingHeight }}>
          {sections.map(({ side, columns, width, className }) => (
            <div key={side ?? 'center'} className={className} style={{ width }}>
              {renderFloating(side ? columns : centerColumns)}
            </div>
          ))}
        </div>
      )}
      {drag?.target && <div className="gf-drop-indicator" style={{ left: drag.target.x }} />}
      {drag && (
        <div className="gf-drag-ghost" style={{ left: drag.x + 12, top: drag.y + 14 }}>
          {drag.label}
        </div>
      )}
    </div>
  );
}
