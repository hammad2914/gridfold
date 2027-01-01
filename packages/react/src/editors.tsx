import { toDateKey, type ColDef, type Column, type GridStore, type ResolvedColumn, type RowNode } from '@gridfold/core';
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { useGrid } from './context';
import { DateField, Dropdown } from './controls';
import type { CellEditorProps } from './types';

/** True for columns drawn as a checkbox, which toggle in place and never open an editor. */
export function isBooleanColumn(def: ColDef): boolean {
  return def.cellDataType === 'boolean' || def.cellEditor === 'checkbox';
}

/**
 * The classes that align a cell and its header. Text stands where its lines start and numbers where they
 * end, so both change sides from right to left. A side a column names itself stays as it is.
 */
export function alignClass(def: ColDef, rtl: boolean): string {
  const [start, end] = rtl ? ['right', 'left'] : ['left', 'right'];
  let side: string = start!;
  if (def.align) side = def.align;
  else if (def.cellDataType === 'number' || def.filter === 'number' || def.cellEditor === 'number') side = end!;
  else if (isBooleanColumn(def)) side = 'center';
  return side === end ? `gf-align-${side} gf-align-end` : `gf-align-${side}`;
}

function inferEditor(def: ColDef, value: unknown): string {
  if (def.cellDataType === 'number' || typeof value === 'number') return 'number';
  if (def.cellDataType === 'date' || value instanceof Date) return 'date';
  return 'text';
}

interface InputEditorProps {
  kind: 'text' | 'number' | 'largeText';
  initialText: string;
  /** Typed text that started the edit; the caret goes after it. */
  typed: boolean;
  label: string;
  rtl: boolean;
  onValueChange: (value: unknown) => void;
}

function InputEditor({ kind, initialText, typed, label, rtl, onValueChange }: InputEditorProps) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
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
    className: 'gf-editor-input',
    defaultValue: initialText,
    // A number reads from left to right everywhere. Text goes by its first letter.
    dir: rtl ? (kind === 'number' ? 'ltr' : 'auto') : undefined,
    'aria-label': label,
    onChange: (e: { target: { value: string } }) => onValueChange(e.target.value),
  };
  if (kind === 'largeText') return <textarea {...common} rows={5} />;
  return (
    <input
      {...common}
      type="text"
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

function DateEditor({
  initialValue,
  label,
  onValueChange,
  onDone,
}: {
  initialValue: string;
  label: string;
  onValueChange: (value: unknown) => void;
  onDone: (cancel: boolean) => void;
}) {
  const text = useGrid().store.getLocaleText();
  const [value, setValue] = useState(initialValue);
  return (
    <DateField
      openAtOnce
      className="gf-editor-input gf-editor-date"
      label={label}
      placeholder={text.datePlaceholder}
      value={value}
      onChange={(next, picked) => {
        setValue(next);
        onValueChange(next);
        if (picked) onDone(false);
      }}
      onEscape={() => onDone(true)}
    />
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
    // The calendar of a date editor lies outside the cell, but belongs to it.
    if (next instanceof Element && next.closest('.gf-popover-root')) return;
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
    const options = toOptions(def.cellEditorParams?.values);
    content = (
      <Dropdown
        openAtOnce
        className="gf-editor-input gf-editor-select"
        labels={options.map((option) => option.label)}
        index={options.findIndex((option) => option.value === value)}
        label={column.headerName}
        initialSearch={initialKey ?? undefined}
        onPick={(i) => {
          store.setEditingValue(options[i]!.value);
          finish(false);
        }}
        onEscape={() => finish(true)}
      />
    );
  } else if (editor === 'date') {
    content = (
      <DateEditor
        initialValue={toDateKey(value) ?? ''}
        label={column.headerName}
        onValueChange={(next) => store.setEditingValue(next)}
        onDone={finish}
      />
    );
  } else {
    const kind = editor === 'number' || editor === 'largeText' ? editor : 'text';
    const typed = initialKey !== null;
    const current = value == null ? '' : String(value);
    content = (
      <InputEditor
        kind={kind}
        initialText={typed ? initialKey : current}
        typed={typed}
        label={column.headerName}
        rtl={grid.rtl}
        onValueChange={(next) => store.setEditingValue(next)}
      />
    );
  }

  return (
    <div
      ref={wrapper}
      className={multiline ? 'gf-editor gf-editor-large' : 'gf-editor'}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      {content}
    </div>
  );
}
