import { toDateKey, type ColDef, type Column, type GridStore, type ResolvedColumn, type RowNode } from '@opengrid/core';
import {
  useEffect,
  useRef,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { useGrid } from './context';
import type { CellEditorProps } from './types';

/** True for columns drawn as a checkbox, which toggle in place and never open an editor. */
export function isBooleanColumn(def: ColDef): boolean {
  return def.cellDataType === 'boolean' || def.cellEditor === 'checkbox';
}

export function alignOf(def: ColDef): 'left' | 'center' | 'right' {
  if (def.align) return def.align;
  if (def.cellDataType === 'number' || def.filter === 'number' || def.cellEditor === 'number') return 'right';
  if (isBooleanColumn(def)) return 'center';
  return 'left';
}

function inferEditor(def: ColDef, value: unknown): string {
  if (def.cellDataType === 'number' || typeof value === 'number') return 'number';
  if (def.cellDataType === 'date' || value instanceof Date) return 'date';
  return 'text';
}

interface InputEditorProps {
  kind: 'text' | 'number' | 'date' | 'largeText';
  initialText: string;
  /** Typed text that started the edit; the caret goes after it. */
  typed: boolean;
  label: string;
  onValueChange: (value: unknown) => void;
}

function InputEditor({ kind, initialText, typed, label, onValueChange }: InputEditorProps) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (kind === 'date') return;
    if (typed) {
      // The first keystroke is already the new value, so it must be written even if nothing follows.
      onValueChange(initialText);
      el.setSelectionRange(el.value.length, el.value.length);
    } else {
      el.select();
    }
    // Runs once, when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const common = {
    ref,
    className: 'og-editor-input',
    defaultValue: initialText,
    'aria-label': label,
    onChange: (e: { target: { value: string } }) => onValueChange(e.target.value),
  };
  if (kind === 'largeText') return <textarea {...common} rows={5} />;
  return (
    <input
      {...common}
      type={kind === 'date' ? 'date' : 'text'}
      inputMode={kind === 'number' ? 'decimal' : undefined}
      autoComplete="off"
      spellCheck={false}
    />
  );
}

interface Option {
  value: unknown;
  label: string;
}

function toOptions(values: unknown): Option[] {
  if (!Array.isArray(values)) return [];
  return values.map((item) =>
    item !== null && typeof item === 'object' && 'value' in item
      ? { value: (item as Option).value, label: String((item as Option).label ?? (item as Option).value) }
      : { value: item, label: item == null ? '' : String(item) }
  );
}

function SelectEditor({
  options,
  value,
  label,
  onPick,
}: {
  options: Option[];
  value: unknown;
  label: string;
  onPick: (value: unknown) => void;
}) {
  const ref = useRef<HTMLSelectElement>(null);
  const index = options.findIndex((option) => option.value === value);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    try {
      // Opens the list straight away where the browser allows it.
      (el as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // Not allowed without a user gesture in some browsers; the list still opens on click.
    }
  }, []);

  return (
    <select
      ref={ref}
      className="og-editor-input og-editor-select"
      aria-label={label}
      defaultValue={index === -1 ? '' : String(index)}
      onChange={(e) => {
        const option = options[Number(e.target.value)];
        if (option) onPick(option.value);
      }}
    >
      {index === -1 && <option value="" />}
      {options.map((option, i) => (
        <option key={i} value={String(i)}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

interface EditorHostProps {
  store: GridStore;
  resolved: ResolvedColumn;
  column: Column;
  node: RowNode;
  rowIndex: number;
  initialKey: string | null;
}

/** Draws the editor of the cell being edited, and turns its keys into commit, cancel and move. */
export function EditorHost({ store, resolved, column, node, rowIndex, initialKey }: EditorHostProps): ReactElement {
  const grid = useGrid();
  const wrapper = useRef<HTMLDivElement>(null);
  const def = column.def;
  const value = store.valueOf(resolved, node);
  const editor = (def.cellEditor as string | ComponentType<CellEditorProps> | undefined) ?? inferEditor(def, value);
  const multiline = editor === 'largeText';

  const finish = (cancel: boolean) => {
    store.stopEditing(cancel);
    grid.requestCellFocus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    } else if (event.key === 'Enter' && !(multiline && event.shiftKey)) {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    } else if (event.key === 'Tab') {
      // Tab commits and carries on editing in the next cell, as a spreadsheet does.
      event.preventDefault();
      event.stopPropagation();
      store.stopEditing(false);
      if (store.navigate('Tab', { backwards: event.shiftKey })) {
        const next = store.getFocusedCell();
        if (next) store.startEditing(next.rowIndex, next.colId);
      }
      grid.requestCellFocus();
    }
  };

  const onBlur = (event: FocusEvent) => {
    if (store.getOption('stopEditingWhenCellsLoseFocus') === false) return;
    const next = event.relatedTarget as Node | null;
    if (next && wrapper.current?.contains(next)) return;
    const editing = store.getEditingCell();
    if (editing && editing.rowId === node.id && editing.colId === column.colId) store.stopEditing(false);
  };

  let content: ReactElement;
  if (typeof editor === 'function' || (typeof editor === 'object' && editor !== null)) {
    const Custom = editor as ComponentType<CellEditorProps>;
    content = (
      <Custom
        value={value}
        data={node.data}
        node={node}
        column={column}
        colDef={def}
        rowIndex={rowIndex}
        api={store}
        context={store.getOption('context')}
        initialKey={initialKey}
        params={def.cellEditorParams}
        onValueChange={(next) => store.setEditingValue(next)}
        stopEditing={(cancel) => finish(!!cancel)}
      />
    );
  } else if (editor === 'select') {
    content = (
      <SelectEditor
        options={toOptions(def.cellEditorParams?.values)}
        value={value}
        label={column.headerName}
        onPick={(next) => {
          store.setEditingValue(next);
          finish(false);
        }}
      />
    );
  } else {
    const kind = editor === 'number' || editor === 'date' || editor === 'largeText' ? editor : 'text';
    const typed = initialKey !== null && kind !== 'date';
    const current = value == null ? '' : kind === 'date' ? (toDateKey(value) ?? '') : String(value);
    content = (
      <InputEditor
        kind={kind}
        initialText={typed ? initialKey : current}
        typed={typed}
        label={column.headerName}
        onValueChange={(next) => store.setEditingValue(next)}
      />
    );
  }

  return (
    <div
      ref={wrapper}
      className={multiline ? 'og-editor og-editor-large' : 'og-editor'}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      {content}
    </div>
  );
}
