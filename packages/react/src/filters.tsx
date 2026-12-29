import {
  formatNumberCondition,
  formatText,
  isFilterActive,
  parseNumberExpression,
  type BuiltInFilter,
  type ColDef,
  type Column,
  type ColumnFilterModel,
  type GridStore,
  type JoinOperator,
  type LocaleText,
} from '@gridfold/core';
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import { cx, formatCount, useStoreVersion } from './context';
import { SearchIcon } from './icons';

export type FilterKind = BuiltInFilter | 'custom';

/** Which filter a column uses, or null when it has none. */
export function filterKindOf(def: ColDef): FilterKind | null {
  const filter = def.filter;
  if (!filter) return null;
  if (filter === true) {
    if (def.cellDataType === 'number') return 'number';
    if (def.cellDataType === 'date') return 'date';
    return 'text';
  }
  return typeof filter === 'string' ? filter : 'custom';
}

/**
 * Runs a callback after a pause, and at once when the component goes away.
 * Pass `immediate` to run it now, in place of anything still waiting.
 */
function useDebounced(delay: number): (fn: () => void, immediate?: boolean) => void {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      pending.current?.();
      pending.current = null;
    },
    []
  );
  return (fn, immediate = false) => {
    if (timer.current) clearTimeout(timer.current);
    if (immediate) {
      pending.current = null;
      fn();
      return;
    }
    pending.current = fn;
    timer.current = setTimeout(() => {
      pending.current = null;
      fn();
    }, delay);
  };
}

/* ------------------------------------------------------------------ */
/* Text, number and date filters                                       */
/* ------------------------------------------------------------------ */

type ConditionKind = 'text' | 'number' | 'date';

interface DraftCondition {
  type: string;
  a: string;
  b: string;
}

interface Draft {
  operator: JoinOperator;
  conditions: [DraftCondition, DraftCondition];
}

const TYPES: Record<ConditionKind, (keyof LocaleText)[]> = {
  text: ['contains', 'notContains', 'equals', 'notEqual', 'startsWith', 'endsWith', 'blank', 'notBlank'],
  number: [
    'equals',
    'notEqual',
    'greaterThan',
    'greaterThanOrEqual',
    'lessThan',
    'lessThanOrEqual',
    'inRange',
    'blank',
    'notBlank',
  ],
  date: ['equals', 'notEqual', 'before', 'after', 'inRange', 'blank', 'notBlank'],
};

const DEFAULT_TYPE: Record<ConditionKind, string> = { text: 'contains', number: 'equals', date: 'equals' };

function emptyCondition(kind: ConditionKind): DraftCondition {
  return { type: DEFAULT_TYPE[kind], a: '', b: '' };
}

function toDraft(model: ColumnFilterModel | null, kind: ConditionKind): Draft {
  const draft: Draft = { operator: 'AND', conditions: [emptyCondition(kind), emptyCondition(kind)] };
  if (!model || model.filterType !== kind) return draft;
  draft.operator = model.operator ?? 'AND';
  model.conditions.slice(0, 2).forEach((condition, i) => {
    const c = condition as { type: string; filter?: unknown; filterTo?: unknown; dateFrom?: unknown; dateTo?: unknown };
    const a = kind === 'date' ? c.dateFrom : c.filter;
    const b = kind === 'date' ? c.dateTo : c.filterTo;
    draft.conditions[i] = { type: c.type, a: a == null ? '' : String(a), b: b == null ? '' : String(b) };
  });
  return draft;
}

function toModel(draft: Draft, kind: ConditionKind): ColumnFilterModel | null {
  const conditions = draft.conditions.map((c) => {
    if (kind === 'text') return { type: c.type, filter: c.a };
    if (kind === 'number') {
      return {
        type: c.type,
        filter: c.a.trim() === '' ? null : Number(c.a),
        filterTo: c.b.trim() === '' ? null : Number(c.b),
      };
    }
    return { type: c.type, dateFrom: c.a || null, dateTo: c.b || null };
  });
  // A condition that is still empty is left out, so it cannot hide every row.
  const complete = conditions.filter((c) => isFilterActive({ filterType: kind, conditions: [c] } as ColumnFilterModel));
  if (complete.length === 0) return null;
  return { filterType: kind, operator: draft.operator, conditions: complete } as ColumnFilterModel;
}

function needsValue(type: string): boolean {
  return type !== 'blank' && type !== 'notBlank';
}

function ConditionFilter({ store, column, kind }: { store: GridStore; column: Column; kind: ConditionKind }) {
  const text = store.getLocaleText();
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(store.getColumnFilter(column.colId), kind));
  const debounce = useDebounced(column.def.filterParams?.debounceMs ?? 250);

  const update = (next: Draft, immediate: boolean) => {
    setDraft(next);
    // Typing waits for a pause; picking a comparison applies at once.
    debounce(() => store.setColumnFilter(column.colId, toModel(next, kind)), immediate);
  };

  const setCondition = (index: 0 | 1, patch: Partial<DraftCondition>, immediate = false) => {
    const conditions: [DraftCondition, DraftCondition] = [draft.conditions[0], draft.conditions[1]];
    conditions[index] = { ...conditions[index], ...patch };
    update({ ...draft, conditions }, immediate);
  };

  const first = draft.conditions[0];
  const firstComplete = toModel({ ...draft, conditions: [first, emptyCondition(kind)] }, kind) !== null;
  const inputType = kind === 'date' ? 'date' : 'text';

  const renderCondition = (index: 0 | 1): ReactElement => {
    const condition = draft.conditions[index];
    return (
      <div className="gf-filter-condition">
        <select
          className="gf-input gf-select"
          aria-label={text.filterCondition}
          value={condition.type}
          onChange={(e) => setCondition(index, { type: e.target.value }, true)}
        >
          {TYPES[kind].map((type) => (
            <option key={type} value={type}>
              {text[type]}
            </option>
          ))}
        </select>
        {needsValue(condition.type) && (
          <input
            className="gf-input"
            type={inputType}
            inputMode={kind === 'number' ? 'decimal' : undefined}
            data-autofocus={index === 0 ? '' : undefined}
            aria-label={condition.type === 'inRange' ? text.from : text.filterValue}
            placeholder={condition.type === 'inRange' ? text.from : text.filterPlaceholder}
            value={condition.a}
            onChange={(e) => setCondition(index, { a: e.target.value })}
          />
        )}
        {condition.type === 'inRange' && (
          <input
            className="gf-input"
            type={inputType}
            inputMode={kind === 'number' ? 'decimal' : undefined}
            aria-label={text.to}
            placeholder={text.to}
            value={condition.b}
            onChange={(e) => setCondition(index, { b: e.target.value })}
          />
        )}
      </div>
    );
  };

  return (
    <div className="gf-filter-panel">
      {renderCondition(0)}
      {firstComplete && (
        <>
          <div className="gf-filter-join" role="radiogroup" aria-label={text.joinConditions}>
            {(['AND', 'OR'] as const).map((operator) => (
              <label key={operator} className="gf-radio">
                <input
                  type="radio"
                  name={`${id}-join`}
                  checked={draft.operator === operator}
                  onChange={() => update({ ...draft, operator }, true)}
                />
                {operator === 'AND' ? text.and : text.or}
              </label>
            ))}
          </div>
          {renderCondition(1)}
        </>
      )}
      <div className="gf-filter-actions">
        <button
          type="button"
          className="gf-button"
          onClick={() => {
            setDraft(toDraft(null, kind));
            store.setColumnFilter(column.colId, null);
          }}
        >
          {text.clearFilter}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Set filter                                                          */
/* ------------------------------------------------------------------ */

const MAX_LISTED = 500;

function SetFilter({ store, column }: { store: GridStore; column: Column }) {
  const text = store.getLocaleText();
  const version = useStoreVersion(store);
  const [search, setSearch] = useState('');
  const selectAllRef = useRef<HTMLInputElement>(null);

  // The list follows the other filters, so it is read again whenever the grid changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const values = useMemo(() => store.getSetFilterValues(column.colId), [store, column.colId, version]);
  const model = store.getColumnFilter(column.colId);
  const selected = useMemo(
    () => (model && model.filterType === 'set' ? new Set(model.values) : null),
    [model]
  );
  const isOn = (key: string) => (selected ? selected.has(key) : true);

  const needle = search.trim().toLowerCase();
  const visible = needle ? values.filter((v) => v.label.toLowerCase().includes(needle)) : values;
  const onCount = visible.reduce((n, v) => n + (isOn(v.key) ? 1 : 0), 0);
  const allOn = visible.length > 0 && onCount === visible.length;
  const someOn = onCount > 0 && !allOn;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someOn;
  }, [someOn]);

  const commit = (keys: Set<string>) => {
    const everything = values.every((v) => keys.has(v.key));
    store.setColumnFilter(column.colId, everything ? null : { filterType: 'set', values: Array.from(keys) });
  };

  const toggle = (key: string) => {
    const keys = new Set(selected ?? values.map((v) => v.key));
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    commit(keys);
  };

  const toggleAll = () => {
    if (needle) {
      // With a search, "select all" keeps exactly what the search found.
      const exactly = selected !== null && selected.size === visible.length && allOn;
      commit(exactly ? new Set() : new Set(visible.map((v) => v.key)));
    } else {
      commit(allOn ? new Set() : new Set(values.map((v) => v.key)));
    }
  };

  const listed = visible.slice(0, MAX_LISTED);

  return (
    <div className="gf-filter-panel gf-set-filter">
      <label className="gf-search">
        <SearchIcon />
        <input
          className="gf-input"
          type="text"
          data-autofocus=""
          aria-label={text.searchValues}
          placeholder={text.searchValues}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {visible.length === 0 ? (
        <p className="gf-empty-note">{text.noValues}</p>
      ) : (
        <>
          <label className="gf-check-row gf-check-all">
            <input ref={selectAllRef} type="checkbox" className="gf-checkbox" checked={allOn} onChange={toggleAll} />
            <span>{needle ? text.selectAllResults : text.selectAll}</span>
          </label>
          <div className="gf-set-list" role="group" aria-label={column.headerName}>
            {listed.map((v) => (
              <label key={v.key} className="gf-check-row">
                <input type="checkbox" className="gf-checkbox" checked={isOn(v.key)} onChange={() => toggle(v.key)} />
                <span className={cx('gf-check-label', v.key === '' && 'gf-muted')}>{v.label}</span>
                {v.count > 0 && <span className="gf-count">{formatCount(v.count)}</span>}
              </label>
            ))}
            {visible.length > listed.length && (
              <p className="gf-empty-note">
                {formatText(text.moreValues, { count: formatCount(visible.length - listed.length) })}
              </p>
            )}
          </div>
        </>
      )}
      <div className="gf-filter-actions">
        <button type="button" className="gf-button" onClick={() => store.setColumnFilter(column.colId, null)}>
          {text.clearFilter}
        </button>
      </div>
    </div>
  );
}

/** The contents of a column's filter popover. */
export function FilterPanel({ store, column }: { store: GridStore; column: Column }) {
  const kind = filterKindOf(column.def);
  if (kind === 'set') return <SetFilter store={store} column={column} />;
  if (kind === 'text' || kind === 'number' || kind === 'date') {
    return <ConditionFilter store={store} column={column} kind={kind} />;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Floating filters: the row of filter boxes under the header          */
/* ------------------------------------------------------------------ */

function floatingText(model: ColumnFilterModel | null, kind: FilterKind): string {
  if (!model || model.filterType !== kind) return '';
  if (model.filterType === 'text') return model.conditions[0]?.filter ?? '';
  if (model.filterType === 'number') return formatNumberCondition(model.conditions[0]);
  if (model.filterType === 'date') return model.conditions[0]?.dateFrom ?? '';
  return '';
}

function floatingModel(value: string, kind: FilterKind, current: ColumnFilterModel | null): ColumnFilterModel | null {
  if (value.trim() === '') return null;
  if (kind === 'text') {
    // Typing keeps the comparison chosen in the filter panel, when one was chosen.
    const type = current?.filterType === 'text' ? (current.conditions[0]?.type ?? 'contains') : 'contains';
    return { filterType: 'text', conditions: [{ type: type === 'blank' || type === 'notBlank' ? 'contains' : type, filter: value }] };
  }
  if (kind === 'number') {
    const condition = parseNumberExpression(value);
    return condition ? { filterType: 'number', conditions: [condition] } : null;
  }
  if (kind === 'date') return { filterType: 'date', conditions: [{ type: 'equals', dateFrom: value }] };
  return null;
}

function FloatingInput({ store, column, kind }: { store: GridStore; column: Column; kind: 'text' | 'number' | 'date' }) {
  const text = store.getLocaleText();
  const model = store.getColumnFilter(column.colId);
  const fromModel = floatingText(model, kind);
  const [value, setValue] = useState(fromModel);
  const focused = useRef(false);
  const debounce = useDebounced(column.def.filterParams?.debounceMs ?? 250);

  // Follow the filter when it changes elsewhere, but never while the user is typing here.
  useEffect(() => {
    if (!focused.current) setValue(fromModel);
  }, [fromModel]);

  return (
    <input
      className="gf-input gf-floating-input"
      type={kind === 'date' ? 'date' : 'text'}
      inputMode={kind === 'number' ? 'decimal' : undefined}
      aria-label={formatText(text.filterFor, { column: column.headerName })}
      title={kind === 'number' ? text.numberFilterHint : undefined}
      value={value}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
      }}
      onChange={(e) => {
        const next = e.target.value;
        setValue(next);
        debounce(() => {
          // A number that cannot be read yet leaves the current filter alone.
          const nextModel = floatingModel(next, kind, store.getColumnFilter(column.colId));
          if (nextModel === null && next.trim() !== '') return;
          store.setColumnFilter(column.colId, nextModel);
        });
      }}
    />
  );
}

function FloatingSetButton({
  store,
  column,
  onOpen,
}: {
  store: GridStore;
  column: Column;
  onOpen: (anchor: HTMLElement) => void;
}) {
  const text = store.getLocaleText();
  const model = store.getColumnFilter(column.colId);
  let label = text.allValues;
  if (model && model.filterType === 'set') {
    label =
      model.values.length === 1
        ? model.values[0] === ''
          ? text.blanks
          : model.values[0]!
        : formatText(text.selectedCount, { count: model.values.length });
  }
  return (
    <button
      type="button"
      className={cx('gf-input gf-floating-set', !!model && 'gf-floating-set-active')}
      aria-label={formatText(text.filterFor, { column: column.headerName })}
      aria-haspopup="dialog"
      onClick={(e) => onOpen(e.currentTarget)}
    >
      <span>{label}</span>
    </button>
  );
}

/** The filter box shown under a column header. */
export function FloatingFilter({
  store,
  column,
  onOpen,
}: {
  store: GridStore;
  column: Column;
  onOpen: (anchor: HTMLElement) => void;
}) {
  const kind = filterKindOf(column.def);
  if (kind === 'text' || kind === 'number' || kind === 'date') {
    return <FloatingInput store={store} column={column} kind={kind} />;
  }
  if (kind === 'set') return <FloatingSetButton store={store} column={column} onOpen={onOpen} />;
  return null;
}
