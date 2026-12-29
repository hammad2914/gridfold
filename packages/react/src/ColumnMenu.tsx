import { formatText, type Column, type GridStore } from '@opengrid/core';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx, useStoreVersion } from './context';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  ColumnsIcon,
  EyeOffIcon,
  FilterIcon,
  GroupIcon,
  PinIcon,
  ResetIcon,
  ResizeIcon,
  SearchIcon,
} from './icons';

interface MenuItemProps {
  icon?: ReactNode;
  label: string;
  onSelect: () => void;
  /** Makes the item one of a set of choices, of which this one is or is not the current one. */
  checked?: boolean;
  /** Draws the item as in effect, without making it a choice: a filter that is on. */
  marked?: boolean;
  /** Focus comes back to this item when the view it opened is closed. */
  returnsFocus?: boolean;
  trailing?: ReactNode;
}

function MenuItem({ icon, label, onSelect, checked, marked, returnsFocus, trailing }: MenuItemProps) {
  return (
    <button
      type="button"
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      className={cx('og-menu-item', (checked || marked) && 'og-menu-item-checked')}
      tabIndex={-1}
      data-returns-focus={returnsFocus ? '' : undefined}
      onClick={onSelect}
    >
      <span className="og-menu-icon">{icon}</span>
      <span className="og-menu-label">{label}</span>
      {trailing}
    </button>
  );
}

/** Moves focus between menu items with the arrow keys, Home and End. */
function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')
  );
  if (items.length === 0) return;
  event.preventDefault();
  const current = items.indexOf(document.activeElement as HTMLElement);
  let next = 0;
  if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length;
  else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1;
  else if (event.key === 'End') next = items.length - 1;
  items[next]!.focus();
}

function ColumnChooser({ store, onBack }: { store: GridStore; onBack: () => void }) {
  const text = store.getLocaleText();
  useStoreVersion(store);
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const state = store.getColumnStateRef();
  const resolved = store.getResolved();
  const grouped = new Set(store.getOption('showGroupedColumns') ? [] : store.getRowGroupColumns());

  const rows = state
    .map((s) => ({ state: s, column: resolved.byId.get(s.colId) }))
    .filter(({ column }) => column && !column.isSelection && !column.isAutoGroup && column.headerName !== '')
    .filter(({ column }) => !needle || column!.headerName.toLowerCase().includes(needle));

  return (
    <div className="og-column-chooser">
      <div className="og-chooser-head">
        <button type="button" className="og-icon-button" aria-label={text.back} onClick={onBack}>
          <ChevronLeftIcon />
        </button>
        <span className="og-chooser-title">{text.chooseColumns}</span>
      </div>
      <label className="og-search">
        <SearchIcon />
        <input
          className="og-input"
          type="text"
          autoFocus
          aria-label={text.searchColumns}
          placeholder={text.searchColumns}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <div className="og-set-list" role="group" aria-label={text.chooseColumns}>
        {rows.map(({ state: s, column }) => (
          <label key={s.colId} className="og-check-row">
            <input
              type="checkbox"
              className="og-checkbox"
              checked={!s.hide && !grouped.has(s.colId)}
              disabled={grouped.has(s.colId)}
              onChange={(e) => store.setColumnVisible(s.colId, e.target.checked)}
            />
            <span className="og-check-label">{column!.headerName}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** The contents of a column's menu popover. */
export function ColumnMenu({
  store,
  column,
  onClose,
  onFilter,
}: {
  store: GridStore;
  column: Column;
  onClose: () => void;
  /** Opens this column's filter in place of the menu. Left out when the column has no filter panel. */
  onFilter?: () => void;
}) {
  const text = store.getLocaleText();
  const [view, setView] = useState<'menu' | 'columns'>('menu');
  useStoreVersion(store);

  // Coming back from the column chooser, focus returns to the menu; the popover itself only
  // places focus when it opens.
  const menuRef = useRef<HTMLDivElement>(null);
  const cameBack = useRef(false);
  useEffect(() => {
    if (view !== 'menu' || !cameBack.current) return;
    cameBack.current = false;
    menuRef.current?.querySelector<HTMLElement>('[data-returns-focus]')?.focus();
  }, [view]);

  if (view === 'columns') {
    return (
      <ColumnChooser
        store={store}
        onBack={() => {
          cameBack.current = true;
          setView('menu');
        }}
      />
    );
  }

  // Moving a column one place is the keyboard's way of dragging its header.
  const section = column.pinned === 'left' ? 'left' : column.pinned === 'right' ? 'right' : 'center';
  const siblings = store.getDisplayedColumns()[section].filter((c) => !c.isSelection && !c.isAutoGroup);
  const place = siblings.findIndex((c) => c.colId === column.colId);
  const before = place > 0 ? siblings[place - 1] : undefined;
  const after = place !== -1 ? siblings[place + 1] : undefined;
  const movable = !column.def.suppressMovable && !column.isSelection && !column.isAutoGroup;

  const def = column.def;
  const colId = column.colId;
  const sort = store.getSortModel().find((item) => item.colId === colId)?.sort ?? null;
  const groupCols = store.getRowGroupColumns();
  const canGroup = def.enableRowGroup !== false && !column.isAutoGroup && !column.isSelection;
  const run = (action: () => void) => () => {
    action();
    onClose();
  };
  const setSort = (direction: 'asc' | 'desc' | null) =>
    run(() => store.setSortModel(direction ? [{ colId, sort: direction }] : []));

  return (
    <div ref={menuRef} className="og-menu" role="menu" aria-label={column.headerName} onKeyDown={onMenuKeyDown}>
      {def.sortable !== false && (
        <>
          <MenuItem icon={<ArrowUpIcon />} label={text.sortAscending} checked={sort === 'asc'} onSelect={setSort('asc')} />
          <MenuItem
            icon={<ArrowDownIcon />}
            label={text.sortDescending}
            checked={sort === 'desc'}
            onSelect={setSort('desc')}
          />
          {sort !== null && <MenuItem icon={<CloseIcon />} label={text.clearSort} onSelect={setSort(null)} />}
          <div className="og-menu-separator" role="separator" />
        </>
      )}

      {onFilter && (
        <>
          <MenuItem
            icon={<FilterIcon />}
            label={text.filterPlaceholder}
            marked={store.isColumnFilterActive(colId)}
            onSelect={onFilter}
          />
          <div className="og-menu-separator" role="separator" />
        </>
      )}

      <MenuItem
        icon={<PinIcon />}
        label={text.pinLeft}
        checked={column.pinned === 'left'}
        onSelect={run(() => store.setColumnPinned(colId, 'left'))}
      />
      <MenuItem
        icon={<PinIcon style={{ transform: 'scaleX(-1)' }} />}
        label={text.pinRight}
        checked={column.pinned === 'right'}
        onSelect={run(() => store.setColumnPinned(colId, 'right'))}
      />
      {column.pinned !== null && (
        <MenuItem icon={<CloseIcon />} label={text.unpin} onSelect={run(() => store.setColumnPinned(colId, null))} />
      )}
      {movable && before && (
        <MenuItem
          icon={<ChevronLeftIcon />}
          label={text.moveLeft}
          onSelect={run(() => store.moveColumn(colId, before.colId, 'before'))}
        />
      )}
      {movable && after && (
        <MenuItem
          icon={<ChevronRightIcon />}
          label={text.moveRight}
          onSelect={run(() => store.moveColumn(colId, after.colId, 'after'))}
        />
      )}
      <div className="og-menu-separator" role="separator" />

      {def.resizable !== false && (
        <MenuItem icon={<ResizeIcon />} label={text.autoSizeColumn} onSelect={run(() => store.autoSizeColumn(colId))} />
      )}
      <MenuItem icon={<ResizeIcon />} label={text.autoSizeAllColumns} onSelect={run(() => store.autoSizeAllColumns())} />
      <div className="og-menu-separator" role="separator" />

      {canGroup &&
        (groupCols.includes(colId) ? (
          <MenuItem
            icon={<GroupIcon />}
            label={formatText(text.ungroupBy, { column: column.headerName })}
            onSelect={run(() => store.removeRowGroupColumn(colId))}
          />
        ) : (
          <MenuItem
            icon={<GroupIcon />}
            label={formatText(text.groupBy, { column: column.headerName })}
            onSelect={run(() => store.addRowGroupColumn(colId))}
          />
        ))}
      {column.isAutoGroup && groupCols.length > 0 && (
        <MenuItem
          icon={<GroupIcon />}
          label={formatText(text.ungroupBy, {
            column: groupCols.map((id) => store.getColumn(id)?.headerName ?? id).join(', '),
          })}
          onSelect={run(() => store.setRowGroupColumns([]))}
        />
      )}
      {!column.isAutoGroup && (
        <MenuItem icon={<EyeOffIcon />} label={text.hideColumn} onSelect={run(() => store.setColumnVisible(colId, false))} />
      )}
      <MenuItem
        icon={<ColumnsIcon />}
        label={text.chooseColumns}
        returnsFocus
        trailing={<ChevronRightIcon />}
        onSelect={() => setView('columns')}
      />
      <MenuItem icon={<ResetIcon />} label={text.resetColumns} onSelect={run(() => store.resetColumnState())} />
    </div>
  );
}
