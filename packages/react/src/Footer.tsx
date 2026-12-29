import { formatText, type GridStore } from '@opengrid/core';
import type { ReactElement, ReactNode } from 'react';
import { formatCount } from './context';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, FirstIcon, GroupIcon, LastIcon } from './icons';

/** The columns rows are grouped by, each with a button to stop grouping by it. */
export function GroupBar({ store }: { store: GridStore }): ReactElement {
  const text = store.getLocaleText();
  const groupColumns = store.getRowGroupColumns();
  return (
    <div className="og-group-bar" role="toolbar" aria-label={text.group}>
      <GroupIcon />
      {groupColumns.length === 0 ? (
        <span className="og-group-bar-hint">{text.groupBarEmpty}</span>
      ) : (
        groupColumns.map((colId, i) => {
          const name = store.getColumn(colId)?.headerName ?? colId;
          return (
            <span key={colId} className="og-group-chip">
              {i > 0 && <ChevronRightIcon />}
              <span className="og-group-chip-body">
                {name}
                <button
                  type="button"
                  className="og-icon-button"
                  aria-label={formatText(text.removeGroup, { column: name })}
                  onClick={() => store.removeRowGroupColumn(colId)}
                >
                  <CloseIcon />
                </button>
              </span>
            </span>
          );
        })
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="og-stat">
      <span className="og-stat-label">{label}</span>
      <span className="og-stat-value">{value}</span>
    </span>
  );
}

/** Row counts on the left; totals of the selected cells on the right. */
export function StatusBar({ store }: { store: GridStore }): ReactElement {
  const text = store.getLocaleText();
  const total = store.getTotalRowCount();
  const filtered = store.getFilteredRows().length;
  const selected = store.getSelectedIdSet().size;
  const summary = store.getRangeSummary();

  return (
    <div className="og-status-bar" role="status" aria-live="polite">
      <div className="og-status-group">
        <Stat label={text.totalRows} value={formatCount(total)} />
        {filtered !== total && <Stat label={text.filteredRows} value={formatCount(filtered)} />}
        {selected > 0 && <Stat label={text.selectedRows} value={formatCount(selected)} />}
      </div>
      {summary && summary.cellCount > 1 && (
        <div className="og-status-group">
          {summary.avg !== null && <Stat label={text.average} value={formatCount(summary.avg)} />}
          <Stat label={text.count} value={formatCount(summary.cellCount)} />
          {summary.min !== null && <Stat label={text.min} value={formatCount(summary.min)} />}
          {summary.max !== null && <Stat label={text.max} value={formatCount(summary.max)} />}
          {summary.numberCount > 0 && <Stat label={text.sum} value={formatCount(summary.sum)} />}
        </div>
      )}
    </div>
  );
}

const DEFAULT_PAGE_SIZES = [25, 50, 100, 250];

export function Pagination({ store }: { store: GridStore }): ReactElement {
  const text = store.getLocaleText();
  const page = store.getPage();
  const pageSize = store.getPageSize();
  const pageCount = store.getPageCount();
  const total = store.getPaginationRowCount();
  const from = total === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);

  const configured = store.getOption('pageSizeOptions') ?? DEFAULT_PAGE_SIZES;
  const sizes = configured.includes(pageSize) ? configured : [...configured, pageSize].sort((a, b) => a - b);

  return (
    <nav className="og-pagination" aria-label={text.pagination}>
      <label className="og-page-size">
        <span>{text.rowsPerPage}</span>
        <select
          className="og-input og-select"
          value={pageSize}
          onChange={(e) => store.setPageSize(Number(e.target.value))}
        >
          {sizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <span className="og-page-range" aria-live="polite">
        {formatText(text.pageRange, { from: formatCount(from), to: formatCount(to), total: formatCount(total) })}
      </span>
      <span className="og-page-buttons">
        <button
          type="button"
          className="og-icon-button"
          aria-label={text.firstPage}
          disabled={page === 0}
          onClick={() => store.setPage(0)}
        >
          <FirstIcon />
        </button>
        <button
          type="button"
          className="og-icon-button"
          aria-label={text.previousPage}
          disabled={page === 0}
          onClick={() => store.setPage(page - 1)}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button"
          className="og-icon-button"
          aria-label={text.nextPage}
          disabled={page >= pageCount - 1}
          onClick={() => store.setPage(page + 1)}
        >
          <ChevronRightIcon />
        </button>
        <button
          type="button"
          className="og-icon-button"
          aria-label={text.lastPage}
          disabled={page >= pageCount - 1}
          onClick={() => store.setPage(pageCount - 1)}
        >
          <LastIcon />
        </button>
      </span>
    </nav>
  );
}
