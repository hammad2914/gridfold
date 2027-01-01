import {
  formatText,
  GridStore,
  maxScrollHeight,
  rangeBounds,
  ScrollMap,
  type DisplayedColumns,
  type GridApi,
  type GridOptions,
  type NavigationKey,
  type RowLayout,
  type ScrollPosition,
} from '@gridfold/core';
import {
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type FocusEvent,
  type ForwardedRef,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type Ref,
  type TouchEvent as ReactTouchEvent,
  type UIEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { Body, PinnedRows, type RenderRange } from './Body';
import { CellMenu } from './CellMenu';
import { writeClipboard } from './clipboard';
import { ColumnMenu } from './ColumnMenu';
import {
  cx,
  GridContext,
  useIsomorphicLayoutEffect,
  useStoreVersion,
  type GridContextValue,
  type PopoverRequest,
} from './context';
import { scrollAcross, scrolledBy } from './direction';
import { isBooleanColumn } from './editors';
import { filterKindOf, FilterPanel } from './filters';
import { GroupBar, Pagination, StatusBar } from './Footer';
import { Header, type HeaderMetrics } from './Header';
import { Popover } from './Popover';
import type { DataGridProps, GridDensity } from './types';

const DENSITY: Record<GridDensity, { row: number; header: number }> = {
  compact: { row: 28, header: 32 },
  standard: { row: 36, header: 40 },
  comfortable: { row: 44, header: 48 },
};

/** Assumed until the grid has been measured, which also covers rendering on the server. */
const UNMEASURED = { width: 1280, height: 640, pixelRatio: 1 };
/** Rows drawn beyond each edge of the view, so a scroll shows rows at once. */
const OVERSCAN_ROWS = 6;
/** Width drawn beyond each side of the view, in pixels. */
const OVERSCAN_PX = 240;

const NAVIGATION_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

interface ViewState {
  size: { width: number; height: number };
  layout: RowLayout;
  displayed: DisplayedColumns;
  /** Height of what stays in place while the rows scroll: the header and the pinned rows. */
  fixedHeight: number;
  rowHeight: number;
  autoHeight: boolean;
  hasColSpan: boolean;
  range: RenderRange;
  scrollMap: ScrollMap;
  /** Tallest the body may be in this browser. */
  maxHeight: number;
}

/** The rows and centre columns to draw for a scroll position: how far down, and how far from the first column. */
function computeRange(
  top: number,
  across: number,
  view: Omit<ViewState, 'range' | 'rowHeight' | 'scrollMap' | 'maxHeight'>
): RenderRange {
  const { layout, displayed, size } = view;
  let rowStart = 0;
  let rowEnd = -1;
  if (layout.count > 0) {
    if (view.autoHeight) {
      rowEnd = layout.count - 1;
    } else {
      const bodyHeight = Math.max(0, size.height - view.fixedHeight);
      rowStart = Math.max(0, layout.indexAt(top) - OVERSCAN_ROWS);
      rowEnd = Math.min(layout.count - 1, layout.indexAt(top + bodyHeight) + OVERSCAN_ROWS);
    }
  }

  const center = displayed.center;
  let colStart = 0;
  let colEnd = center.length - 1;
  // A cell that spans columns may start outside the view, so spans turn column virtualization off.
  if (!view.hasColSpan && center.length > 0) {
    const from = across - OVERSCAN_PX;
    const to = across + Math.max(0, size.width - displayed.leftWidth - displayed.rightWidth) + OVERSCAN_PX;
    while (colStart < colEnd && center[colStart]!.left + center[colStart]!.width < from) colStart++;
    while (colEnd > colStart && center[colEnd]!.left > to) colEnd--;
  }
  return { rowStart, rowEnd, colStart, colEnd };
}

function sameRange(a: RenderRange, b: RenderRange): boolean {
  return a.rowStart === b.rowStart && a.rowEnd === b.rowEnd && a.colStart === b.colStart && a.colEnd === b.colEnd;
}

/** A value made safe for use inside a quoted attribute selector. */
function quoted(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

function isTextEntry(target: Element): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return target.type !== 'checkbox' && target.type !== 'radio';
  return (target as HTMLElement).isContentEditable;
}

function DataGridInner<TData>(props: DataGridProps<TData>, ref: ForwardedRef<GridApi<TData>>): ReactElement {
  const {
    className,
    style,
    theme: themeProp,
    density: densityProp,
    autoHeight = false,
    statusBar = false,
    detailRenderer,
    loadingOverlay,
    noRowsOverlay,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    ...rest
  } = props;

  // A grid drawn inside another one, in a detail row, looks like its parent unless told otherwise.
  const parent = useContext(GridContext);
  const theme = themeProp ?? parent?.theme ?? 'light';
  const density = densityProp ?? parent?.density ?? 'standard';
  const rtl = rest.rtl ?? parent?.rtl ?? false;
  const sizes = DENSITY[density];
  const options = {
    ...rest,
    rtl,
    rowHeight: rest.rowHeight ?? sizes.row,
    headerHeight: rest.headerHeight ?? sizes.header,
  } as GridOptions<TData>;

  const [store] = useState(() => new GridStore<TData>(options));
  // The store compares the options key by key, so handing them over on every render is cheap.
  useIsomorphicLayoutEffect(() => {
    store.setOptions(options);
  });
  useStoreVersion(store);
  useImperativeHandle(ref, () => store, [store]);

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number; pixelRatio: number } | null>(null);
  const [, setScrollTick] = useState(0);
  const [popover, setPopover] = useState<PopoverRequest | null>(null);

  /* ---------------- measuring ---------------- */

  useIsomorphicLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      const pixelRatio = window.devicePixelRatio || 1;
      setSize((current) =>
        current && current.width === width && current.height === height && current.pixelRatio === pixelRatio
          ? current
          : { width, height, pixelRatio }
      );
      store.setViewportWidth(width);
    };
    measure();
    // Zooming the page changes the pixel ratio, and not always the size of the grid.
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [store]);

  /* ---------------- what to draw ---------------- */

  const displayed = store.getDisplayedColumns();
  const layout = store.getRowLayout();
  const groups = store.getHeaderGroups();
  const text = store.getLocaleText();

  const headerHeight = options.headerHeight!;
  const groupHeight = options.groupHeaderHeight ?? headerHeight;
  const hasFloating = useMemo(
    () => displayed.all.some((c) => c.def.floatingFilter && filterKindOf(c.def) !== null),
    [displayed]
  );
  const hasColSpan = useMemo(() => displayed.all.some((c) => !!c.def.colSpan), [displayed]);
  const floatingHeight = hasFloating ? (options.floatingFilterHeight ?? headerHeight) : 0;
  const metrics: HeaderMetrics = {
    depth: groups.depth,
    groupHeight,
    labelHeight: headerHeight,
    floatingHeight,
    total: groups.depth * groupHeight + headerHeight + floatingHeight,
  };

  const topHeight = store.getPinnedLayout('top').totalHeight;
  const bottomHeight = store.getPinnedLayout('bottom').totalHeight;
  const pinnedTopCount = store.getPinnedRows('top').length;
  const pinnedCount = pinnedTopCount + store.getPinnedRows('bottom').length;
  const fixedHeight = metrics.total + topHeight + bottomHeight;

  const viewSize = size ?? UNMEASURED;
  const view = { size: viewSize, layout, displayed, fixedHeight, autoHeight, hasColSpan };
  const bodyHeight = Math.max(0, viewSize.height - fixedHeight);
  const maxHeight = autoHeight ? Infinity : maxScrollHeight(viewSize.pixelRatio);
  const scrollMap = useMemo(
    () =>
      new ScrollMap(layout.totalHeight, bodyHeight, {
        limit: maxHeight,
        trackHeight: viewSize.height,
        devicePixelRatio: viewSize.pixelRatio,
      }),
    [layout.totalHeight, bodyHeight, maxHeight, viewSize.height, viewSize.pixelRatio]
  );
  const held = useRef<ScrollPosition & { map: ScrollMap }>(null as unknown as ScrollPosition & { map: ScrollMap });
  if (!held.current) held.current = { map: scrollMap, scrollTop: 0, shift: 0 };
  /** Where the next render has to scroll to: an offset into the rows, or the same rows ('settle'). */
  const goal = useRef<number | 'settle' | null>(null);
  /** What is known of the scrolling under way: the scrollbar held, a finger down, and wheel movement to come. */
  const scrolling = useRef({ bar: false, touch: false, expected: 0 });
  const positionAt = (top: number): ScrollPosition => {
    const { map } = held.current;
    const { bar, expected } = scrolling.current;
    return map.moved(held.current, top, bar ? map.heldLeap : map.leap + expected);
  };
  /** Keeps a position that `positionAt(top)` led to, and counts the movement to `top` as done. */
  const hold = (map: ScrollMap, { scrollTop, shift }: ScrollPosition, top: number) => {
    const { current } = scrolling;
    current.expected = Math.max(0, current.expected - Math.abs(top - held.current.scrollTop));
    held.current = { map, scrollTop, shift };
  };

  // The scroll position is read from the element itself, so the range can never lag behind it.
  const scroller = viewportRef.current;
  const scrollTop = scroller ? scroller.scrollTop : 0;
  // An element that is not displayed says it is at 0, and goes back to its place when it is shown.
  const hidden = scroller !== null && scroller.clientHeight === 0;
  const aim = hidden ? null : goal.current;
  let position: ScrollPosition = hidden ? held.current : positionAt(scrollTop);
  if (hidden) {
    // Nothing to work out: the position stays the one held.
  } else if (typeof aim === 'number') position = scrollMap.place(aim);
  else if (aim === 'settle' || (scrollMap !== held.current.map && (scrollMap.scaled || held.current.map.scaled))) {
    position = scrollMap.place(position.scrollTop + position.shift);
  }
  const range = computeRange(position.scrollTop + position.shift, scroller ? scrolledBy(scroller, rtl) : 0, view);
  const latest = useRef<ViewState>(null as unknown as ViewState);
  latest.current = { ...view, rowHeight: options.rowHeight!, range, scrollMap, maxHeight };

  // The rows and the scroll position change in one step, before the browser paints either.
  useIsomorphicLayoutEffect(() => {
    const el = viewportRef.current;
    if (hidden) return;
    hold(scrollMap, position, scrollTop);
    // A newer goal, set since this was drawn, is for the next render.
    if (goal.current === aim) goal.current = null;
    if (!el || Math.abs(position.scrollTop - scrollTop) < 0.5) return;
    el.scrollTop = position.scrollTop;
    held.current.scrollTop = el.scrollTop;
  });

  const tracking = useRef({ positionAt, hold });
  tracking.current = { positionAt, hold };

  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settleTimer.current), []);

  /** Once scrolling rests, puts the scrollbar where the rows in view belong on it. */
  const settleSoon = (waited = 0) => {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const { bar, touch, expected } = scrolling.current;
      // Not under the user's hand, and not under an open menu, which closes when the grid scrolls. Nor
      // while a browser that glides after the wheel or a finger has some way to go, as moving the
      // scrollbar would end that. It may never go all the way, so that wait has a limit.
      if (bar || touch || openPopover.current || (expected > 1 && waited < 1_000)) {
        settleSoon(waited + 150);
        return;
      }
      scrolling.current.expected = 0;
      const { map, scrollTop: from, shift } = held.current;
      if (Math.abs(map.place(from + shift).scrollTop - from) < 2) return;
      goal.current ??= 'settle';
      setScrollTick((n) => n + 1);
    }, 150);
  };

  /** A press on the viewport itself, and not on anything in it, is one on its scrollbar. */
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrollMap.scaled || event.target !== event.currentTarget) return;
    scrolling.current.bar = true;
    const release = (e: PointerEvent) => {
      // Browsers do not all report letting go of a scrollbar, but the pointer then moves with no button down.
      if (e.type === 'pointermove' && e.buttons !== 0) return;
      scrolling.current.bar = false;
      for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) window.removeEventListener(type, release, true);
    };
    for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) window.addEventListener(type, release, true);
  };

  // A busy page hears of a lot of scrolling at once. What the wheel or a finger did is never a leap.
  const onWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!scrollMap.scaled || event.ctrlKey) return;
    const unit = event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? viewSize.height : 1;
    scrolling.current.bar = false;
    scrolling.current.expected += Math.abs(event.deltaY) * unit;
    settleSoon();
  };
  const onTouchMove = () => {
    if (scrollMap.scaled) scrolling.current = { bar: false, touch: true, expected: Infinity };
  };
  const onTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length > 0 || !scrolling.current.touch) return;
    scrolling.current.touch = false;
    settleSoon();
  };

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (event.target !== el || el.clientHeight === 0) return;
    const across = scrolledBy(el, rtl);
    rootRef.current?.toggleAttribute('data-gf-scrolled', across > 0);
    const { map, shift } = held.current;
    const moved = positionAt(el.scrollTop);
    // Out of room in the element: the next render moves it.
    const stuck = moved.scrollTop !== el.scrollTop;
    if (!stuck) hold(map, moved, el.scrollTop);
    if (map.scaled) settleSoon();
    const next = computeRange(moved.scrollTop + moved.shift, across, latest.current);
    // Most scroll events stay inside the rows already drawn; only a new range draws again.
    if (stuck || moved.shift !== shift || !sameRange(next, latest.current.range)) setScrollTick((n) => n + 1);
  };

  /* ---------------- focus ---------------- */

  const focusRequested = useRef(false);

  /** The cell the browser's focus is on, for when that cell is drawn anew in another place. */
  const focusedElement = useRef<HTMLElement | null>(null);

  const applyCellFocus = useCallback(() => {
    // A change of value can join a cell with its neighbours or take it apart, and focus stays with it.
    if (focusedElement.current && !focusedElement.current.isConnected) {
      focusedElement.current = null;
      if (store.getSpanColumns().length > 0 && document.activeElement === document.body) focusRequested.current = true;
    }
    if (!focusRequested.current) return;
    const focus = store.getFocusedCell();
    if (!focus || store.getEditingCell()) {
      focusRequested.current = false;
      return;
    }
    const cell = viewportRef.current?.querySelector<HTMLElement>(
      `:scope > .gf-canvas > .gf-body > [data-row-index="${store.getRowSpan(focus.rowIndex, focus.colId).start}"] .gf-cell[data-col-id="${quoted(focus.colId)}"]`
    );
    if (cell) {
      focusRequested.current = false;
      if (document.activeElement !== cell) cell.focus({ preventScroll: true });
    }
  }, [store]);

  const requestCellFocus = useCallback(() => {
    focusRequested.current = true;
    // Usually the next render moves focus. This covers the case where nothing had to be drawn again.
    queueMicrotask(applyCellFocus);
    setTimeout(() => {
      focusRequested.current = false;
    }, 400);
  }, [applyCellFocus]);

  useIsomorphicLayoutEffect(applyCellFocus);

  /* ---------------- what the store needs from the view ---------------- */

  useEffect(() => {
    store.setViewBridge({
      ensureIndexVisible(index) {
        const el = viewportRef.current;
        const rows = store.getRowLayout();
        if (!el || index < 0 || index >= rows.count) return;
        const top = rows.top(index);
        const bottom = top + rows.height(index);
        const { fixedHeight, scrollMap: map, maxHeight } = latest.current;
        const bodyHeight = el.clientHeight - fixedHeight;
        const scaled = map.scaled || rows.totalHeight > maxHeight;
        if (scaled && el.clientHeight === 0) {
          // Not displayed: go there once it is.
          goal.current = top;
          return;
        }
        const now = map.scaled ? tracking.current.positionAt(el.scrollTop) : { scrollTop: el.scrollTop, shift: 0 };
        const offset = typeof goal.current === 'number' ? goal.current : now.scrollTop + now.shift;
        let target: number;
        if (top < offset) target = top;
        else if (bottom > offset + bodyHeight) target = bottom - bodyHeight;
        else return;
        if (!scaled) {
          el.scrollTop = target;
          return;
        }
        const to = el.scrollTop + target - offset;
        if (map.scaled && goal.current === null && Math.abs(target - offset) <= map.leap && to > 0 && to < map.maxScrollTop) {
          tracking.current.hold(map, now, el.scrollTop);
          el.scrollTop = to;
          held.current.scrollTop = el.scrollTop;
          return;
        }
        goal.current = target;
        setScrollTick((n) => n + 1);
      },
      ensureColumnVisible(colId) {
        const el = viewportRef.current;
        const columns = store.getDisplayedColumns();
        const column = columns.byId.get(colId);
        if (!el || !column || column.pinned) return;
        const width = el.clientWidth - columns.leftWidth - columns.rightWidth;
        const across = scrolledBy(el, columns.rtl);
        if (column.left < across) scrollAcross(el, column.left, columns.rtl);
        else if (column.left + column.width > across + width) {
          scrollAcross(el, column.left + column.width - width, columns.rtl);
        }
      },
      measureColumn(colId) {
        const root = rootRef.current;
        if (!root) return null;
        const attribute = `[data-col-id="${quoted(colId)}"]`;
        let widest = 0;
        root.querySelectorAll<HTMLElement>(`.gf-header-leaf${attribute}, .gf-cell${attribute}`).forEach((cell) => {
          if (cell.closest('.gf-grid') !== root) return;
          const content = cell.querySelector<HTMLElement>('.gf-header-text, .gf-cell-content');
          if (!content) return;
          // The text's own width, whether it is cut short now or has room to spare.
          const textRange = document.createRange();
          textRange.selectNodeContents(content);
          const natural = textRange.getBoundingClientRect().width;
          const rest = cell.offsetWidth - content.clientWidth;
          widest = Math.max(widest, Math.ceil(natural + rest) + 2);
        });
        return widest > 0 ? widest : null;
      },
    });
    return () => store.setViewBridge({});
  }, [store]);

  // Tells the store which rows are drawn, so it can load the ones it does not have.
  useEffect(() => {
    store.setVisibleRows(range.rowStart, range.rowEnd);
  });
  useEffect(() => () => store.stopLoading(), [store]);

  const readyFired = useRef(false);
  useEffect(() => {
    if (readyFired.current) return;
    readyFired.current = true;
    store.getOption('onGridReady')?.({ api: store, context: store.getOption('context') });
  }, [store]);

  /* ---------------- keyboard and clipboard ---------------- */

  const ownsEvent = (target: EventTarget): target is HTMLElement =>
    target instanceof HTMLElement && target.closest('.gf-grid') === rootRef.current;

  // Typing makes the browser scroll to the editor. One that is out of view is not kept where its row
  // is, so the grid goes back to that row first.
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>) => {
    const editing = scrollMap.scaled ? store.getEditingCell() : null;
    if (!editing || !ownsEvent(event.target) || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    store.ensureIndexVisible(store.getRowIndex(editing.rowId));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    // Keys from a grid inside a detail row, or from a popover, are not this grid's.
    if (!ownsEvent(target) || target.closest('.gf-header') || store.getEditingCell() || isTextEntry(target)) return;

    const mod = event.ctrlKey || event.metaKey;
    const focus = store.getFocusedCell();
    const node = focus ? store.getDisplayedRowAt(focus.rowIndex) : null;
    const column = focus ? store.getColumn(focus.colId) : null;
    const onControl = target.matches('button, input, a[href]');
    const key = event.key;

    const toggleBoolean = (): boolean => {
      if (!focus || !node || !column || node.kind !== 'data' || !isBooleanColumn(column.def)) return false;
      if (store.isCellEditable(node, column.colId)) {
        const next = !store.getValue(column.colId, node);
        store.setWholeCell(node, column.colId, () => next, 'edit');
      }
      return true;
    };

    // Alt+Down opens what hangs under the row, its group or its detail; Alt+Up closes it.
    if (event.altKey && (key === 'ArrowDown' || key === 'ArrowUp') && node) {
      const open = key === 'ArrowDown';
      if (node.kind === 'group') {
        event.preventDefault();
        store.setGroupExpanded(node, open);
      } else if (node.kind === 'data' && store.getOption('masterDetail') && store.isRowMaster(node)) {
        event.preventDefault();
        store.setDetailExpanded(node.id, open);
      }
      return;
    }

    if (NAVIGATION_KEYS.has(key)) {
      if (event.altKey) return;
      const el = event.currentTarget;
      const pageRows = Math.max(1, Math.floor((el.clientHeight - latest.current.fixedHeight) / latest.current.rowHeight) - 1);
      if (store.navigate(key as NavigationKey, { extend: event.shiftKey, toEdge: mod, pageRows })) {
        event.preventDefault();
        requestCellFocus();
      }
      return;
    }

    switch (key) {
      case 'Tab':
        if (store.getOption('tabToNextCell') === false) return;
        if (store.navigate('Tab', { backwards: event.shiftKey })) {
          event.preventDefault();
          requestCellFocus();
        }
        return;
      case 'Enter':
        if (onControl || !focus || !node) return;
        event.preventDefault();
        if (node.kind === 'group') store.setGroupExpanded(node, !store.isGroupExpanded(node));
        else if (!toggleBoolean() && !store.startEditing(focus.rowIndex, focus.colId)) {
          // A cell that cannot be edited: Enter presses the arrow it holds, if it holds one,
          // and otherwise moves down, as it does in a spreadsheet.
          const toggle = target.querySelector<HTMLElement>(':scope > .gf-toggle');
          if (toggle) toggle.click();
          else if (store.navigate('ArrowDown')) requestCellFocus();
        }
        return;
      case 'F2':
        if (focus && column && !isBooleanColumn(column.def) && store.startEditing(focus.rowIndex, focus.colId)) {
          event.preventDefault();
        }
        return;
      case ' ':
        if (onControl || !focus || !node) return;
        event.preventDefault();
        if (node.kind === 'group' && column?.isAutoGroup) store.setGroupExpanded(node, !store.isGroupExpanded(node));
        else if (!toggleBoolean() && store.getSelectionSettings()) {
          store.selectRowAt(focus.rowIndex, { toggle: true, range: event.shiftKey });
        }
        return;
      case 'Delete':
      case 'Backspace':
        if (!focus) return;
        event.preventDefault();
        store.clearRangeCells();
        return;
      case 'Escape':
        if (focus && store.getCellRanges().length > 0) store.setFocusedCell(focus.rowIndex, focus.colId);
        return;
    }

    if (mod && !event.altKey) {
      const letter = key.toLowerCase();
      if (letter === 'a') {
        event.preventDefault();
        if (store.getOption('cellSelection')) store.selectAllCells();
        else if (store.getSelectionSettings()?.mode === 'multiple') store.selectAll();
      } else if (letter === 'c' || letter === 'x') {
        // Text the user selected with the mouse is theirs to copy.
        const selection = window.getSelection();
        if (!focus || (selection && !selection.isCollapsed)) return;
        event.preventDefault();
        writeClipboard(store.getRangesAsText());
        if (letter === 'x') store.clearRangeCells();
      } else if (letter === 'd') {
        if (!store.getOption('fillHandle') || !store.getOption('cellSelection')) return;
        event.preventDefault();
        store.fillSelection(event.shiftKey ? 'up' : 'down');
      } else if (letter === 'r') {
        if (!store.getOption('fillHandle') || !store.getOption('cellSelection')) return;
        // With one column selected there is nothing to fill, and the keys reload the page as ever.
        const columns = store.getDisplayedColumns();
        const wide = store.getCellRanges().some((range) => {
          const bounds = rangeBounds(range, columns);
          return !!bounds && bounds.right > bounds.left;
        });
        if (!wide) return;
        event.preventDefault();
        store.fillSelection(event.shiftKey ? 'left' : 'right');
      } else if (letter === 'z') {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
      } else if (letter === 'y') {
        event.preventDefault();
        store.redo();
      }
      return;
    }

    // Typing on a cell starts editing it, with what was typed.
    if (key.length === 1 && !event.altKey && focus && node?.kind === 'data' && column && !isBooleanColumn(column.def)) {
      if (store.startEditing(focus.rowIndex, focus.colId, key)) event.preventDefault();
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!ownsEvent(target) || target.closest('.gf-header') || store.getEditingCell() || isTextEntry(target)) return;
    if (!store.getFocusedCell()) return;
    const pasted = event.clipboardData.getData('text/plain');
    if (pasted === '') return;
    event.preventDefault();
    store.pasteText(pasted);
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!store.getOption('contextMenu') || !ownsEvent(target)) return;
    // Text boxes and links keep the browser's own menu, which knows more about them.
    if (isTextEntry(target) || target.closest('a[href]')) return;
    const cell = target.closest<HTMLElement>('.gf-body .gf-cell');
    const rowIndex = Number(cell?.closest<HTMLElement>('[data-row-index]')?.dataset.rowIndex ?? NaN);
    const colId = cell?.dataset.colId;
    const column = colId === undefined ? undefined : store.getDisplayedColumns().byId.get(colId);
    if (!cell || !column || Number.isNaN(rowIndex) || column.isSelection || column.def.suppressNavigable) return;
    event.preventDefault();

    // The menu acts on the selected cells. A cell outside them becomes the selection first.
    const inside = store.getCellRanges().some((range) => {
      const b = store.getRangeBounds(range);
      return !!b && rowIndex >= b.top && rowIndex <= b.bottom && column.index >= b.left && column.index <= b.right;
    });
    if (!inside || store.getEditingCell()) store.setFocusedCell(rowIndex, column.colId);
    // From the keyboard there is no pointer to open at, so the menu hangs from the cell.
    const byPointer = event.button === 2 || event.ctrlKey;
    setPopover({
      kind: 'cell',
      colId: column.colId,
      anchor: cell,
      point: byPointer ? { x: event.clientX, y: event.clientY } : undefined,
    });
  };

  const onBlur = () => {
    focusedElement.current = null;
  };

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    focusedElement.current = event.target.matches('.gf-cell') ? event.target : null;
    // Tabbing into the grid lands on the scroll area; pass focus on to a cell.
    if (event.target !== event.currentTarget || !event.currentTarget.matches(':focus-visible')) return;
    if (store.getDisplayedRowCount() === 0) return;
    if (!store.getFocusedCell()) store.navigate('ArrowDown');
    requestCellFocus();
  };

  /* ---------------- popovers ---------------- */

  const closePopover = useCallback(() => setPopover(null), []);
  const openPopover = useRef(popover);
  openPopover.current = popover;
  // Choosing something in a column's menu closes it and puts focus back on that column's header.
  // The header is looked up afresh, because the choice may have moved the column or hidden it.
  const closeMenu = useCallback(() => {
    const colId = openPopover.current?.colId;
    setPopover(null);
    if (colId === undefined) return;
    setTimeout(() => {
      const root = rootRef.current;
      const label = Array.from(root?.querySelectorAll<HTMLElement>('.gf-header-leaf') ?? [])
        .find((cell) => cell.dataset.colId === colId && cell.closest('.gf-grid') === root)
        ?.querySelector<HTMLElement>('.gf-header-label');
      (label ?? viewportRef.current)?.focus({ preventScroll: true });
    }, 0);
  }, []);
  const closeCellMenu = useCallback(() => {
    setPopover(null);
    requestCellFocus();
  }, [requestCellFocus]);
  const togglePopover = useCallback((request: PopoverRequest) => {
    setPopover((current) =>
      current && current.kind === request.kind && current.colId === request.colId ? null : request
    );
  }, []);

  const context = useMemo<GridContextValue>(
    () => ({
      store,
      rootRef,
      popover,
      togglePopover,
      closePopover,
      requestCellFocus,
      detailRenderer: detailRenderer as GridContextValue['detailRenderer'],
      theme,
      density,
      rtl,
      className,
      style,
    }),
    [store, popover, togglePopover, closePopover, requestCellFocus, detailRenderer, theme, density, rtl, className, style]
  );

  const popoverColumn = popover ? store.getColumn(popover.colId) : null;
  // Cut and paste are offered when some selected cell could be changed.
  const canEditSelection = () => {
    const at = store.getFocusedCell();
    const node = at ? store.getDisplayedRowAt(at.rowIndex) : null;
    if (at && node && store.isCellEditable(node, at.colId)) return true;
    return store.getCellRanges().some((range) => {
      const b = rangeBounds(range, displayed);
      return !!b && displayed.all.slice(b.left, b.right + 1).some((c) => !!c.def.editable);
    });
  };
  const popoverLabel = (request: PopoverRequest, column: string) =>
    request.kind === 'cell'
      ? text.cellMenu
      : formatText(request.kind === 'menu' ? text.columnMenuFor : text.filterFor, { column });
  const popoverFilterKind = popoverColumn ? filterKindOf(popoverColumn.def) : null;

  /* ---------------- overlays ---------------- */

  const totalRows = store.getTotalRowCount();
  const shownRows = layout.count;
  const loadStatus = store.getLoadStatus();
  // Rows loaded in parts are counted after the filters, so there none may mean none that match.
  const filteredOut = totalRows > 0 || (!!options.loadRows && store.isAnyFilterPresent());
  let overlay: ReactElement | null = null;
  if (options.loading) {
    overlay = (
      <div className="gf-overlay gf-overlay-loading" role="status" style={{ top: metrics.total + topHeight, bottom: bottomHeight }}>
        {loadingOverlay ?? (
          <span className="gf-overlay-message">
            <span className="gf-spinner" aria-hidden="true" />
            {text.loading}
          </span>
        )}
      </div>
    );
  } else if (shownRows === 0) {
    overlay = (
      <div className="gf-overlay" role="status" style={{ top: metrics.total + topHeight, bottom: bottomHeight }}>
        {noRowsOverlay ?? (
          <span className="gf-overlay-message">{filteredOut ? text.noMatchingRows : text.noRows}</span>
        )}
      </div>
    );
  }

  const focus = store.getFocusedCell();
  // The header is one row to assistive technology, however many levels of groups it shows.
  const headerRowCount = 1;
  const selection = store.getSelectionSettings();

  return (
    <GridContext.Provider value={context}>
      <div
        ref={rootRef}
        className={cx(
          'gf-grid',
          `gf-density-${density}`,
          autoHeight && 'gf-auto-height',
          !!options.cellSelection && 'gf-cell-selection',
          className
        )}
        dir={rtl ? 'rtl' : 'ltr'}
        data-gf-theme={theme}
        style={style}
      >
        {options.showGroupBar && !options.loadRows && <GroupBar store={store} />}
        <div className="gf-main">
          <div
            ref={viewportRef}
            className="gf-viewport"
            role="grid"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            aria-rowcount={store.isRowCountKnown() ? headerRowCount + pinnedCount + shownRows : -1}
            aria-colcount={displayed.all.length}
            aria-multiselectable={selection ? selection.mode === 'multiple' : undefined}
            aria-busy={options.loading || loadStatus === 'loading' ? true : undefined}
            // The rows change place in the element here, and the browser must not scroll after them.
            style={scrollMap.scaled ? { overflowAnchor: 'none' } : undefined}
            tabIndex={focus && focus.rowIndex < shownRows ? -1 : 0}
            onScroll={onScroll}
            onPointerDown={onPointerDown}
            onWheel={onWheel}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchEnd}
            onKeyDownCapture={onKeyDownCapture}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onContextMenu={onContextMenu}
            onFocus={onFocus}
            onBlur={onBlur}
          >
            <div
              className="gf-canvas"
              style={
                {
                  width: displayed.totalWidth,
                  height: fixedHeight + scrollMap.height,
                  // Lets a group header keep its label in view, clear of the pinned columns.
                  '--gf-start-width': `${rtl ? displayed.rightWidth : displayed.leftWidth}px`,
                  // Lets a tall cell keep its content in view, clear of what stays in place above it.
                  '--gf-top-inset': `${metrics.total + topHeight}px`,
                } as CSSProperties
              }
            >
              <Header
                store={store}
                metrics={metrics}
                colStart={range.colStart}
                colEnd={range.colEnd}
                rootRef={rootRef}
                viewportRef={viewportRef}
                popover={popover}
                onPopover={togglePopover}
                requestCellFocus={requestCellFocus}
              />
              <PinnedRows
                store={store}
                side="top"
                range={range}
                offset={metrics.total}
                firstAriaRowIndex={headerRowCount + 1}
                hasColSpan={hasColSpan}
              />
              <Body
                store={store}
                range={range}
                height={scrollMap.height}
                shift={position.shift}
                viewportRef={viewportRef}
                viewportWidth={size ? size.width : 0}
                topInset={metrics.total + topHeight}
                bottomInset={bottomHeight}
                rowsAbove={headerRowCount + pinnedTopCount}
                hasColSpan={hasColSpan}
                detailRenderer={detailRenderer as GridContextValue['detailRenderer']}
                requestCellFocus={requestCellFocus}
              />
              <PinnedRows
                store={store}
                side="bottom"
                range={range}
                offset={0}
                firstAriaRowIndex={headerRowCount + pinnedTopCount + shownRows + 1}
                hasColSpan={hasColSpan}
              />
            </div>
          </div>
          {overlay}
          {loadStatus === 'failed' && (
            <div className="gf-load-failed" role="alert" style={{ bottom: bottomHeight }}>
              <span>{text.loadFailed}</span>
              <button
                type="button"
                className="gf-button"
                onClick={() => {
                  store.retryLoadRows();
                  // The button goes away, and focus must not go with it.
                  viewportRef.current?.focus({ preventScroll: true });
                }}
              >
                {text.tryAgain}
              </button>
            </div>
          )}
        </div>
        {statusBar && <StatusBar store={store} />}
        {options.pagination && <Pagination store={store} />}
        {popover && popoverColumn && (
          <Popover
            key={`${popover.kind}:${popover.colId}:${popover.point ? `${popover.point.x},${popover.point.y}` : ''}`}
            anchor={popover.anchor}
            point={popover.point}
            onClose={closePopover}
            label={popoverLabel(popover, popoverColumn.headerName)}
            className={popover.kind === 'filter' ? 'gf-popover-filter' : 'gf-popover-menu'}
          >
            {popover.kind === 'cell' ? (
              <CellMenu store={store} editable={canEditSelection()} onClose={closeCellMenu} />
            ) : popover.kind === 'menu' ? (
              <ColumnMenu
                store={store}
                column={popoverColumn}
                onClose={closeMenu}
                onFilter={
                  popoverFilterKind !== null && popoverFilterKind !== 'custom'
                    ? () => setPopover({ kind: 'filter', colId: popover.colId, anchor: popover.anchor })
                    : undefined
                }
              />
            ) : (
              <FilterPanel store={store} column={popoverColumn} />
            )}
          </Popover>
        )}
      </div>
    </GridContext.Provider>
  );
}

/**
 * The grid. It fills its parent, so give the parent a height (or pass `autoHeight`).
 * A ref receives the grid API.
 */
export const DataGrid = forwardRef(DataGridInner) as <TData = any>(
  props: DataGridProps<TData> & { ref?: Ref<GridApi<TData>> }
) => ReactElement;
