import type {
  BuiltInEditor,
  CellParams,
  ColDef as CoreColDef,
  ColGroupDef as CoreColGroupDef,
  GridApi,
  GridOptions,
  RowNode,
} from '@gridfold/core';
import type { ComponentType, CSSProperties, ReactNode } from 'react';

export interface CellRendererProps<TData = any, TValue = any> extends CellParams<TData, TValue> {
  /** The value as text, through `valueFormatter` when the column has one. */
  formattedValue: string;
}

export interface CellEditorProps<TData = any, TValue = any> extends CellParams<TData, TValue> {
  /** The key that started the edit when the user began by typing; otherwise null. */
  initialKey: string | null;
  /** `cellEditorParams` from the column definition. */
  params: any;
  /** Call with the current value on every change. It is written when editing stops. */
  onValueChange: (value: unknown) => void;
  /** Ends the edit. Pass true to discard the value. */
  stopEditing: (cancel?: boolean) => void;
}

export interface DetailRendererProps<TData = any> {
  data: TData;
  node: RowNode<TData>;
  api: GridApi<TData>;
  context: any;
}

export type CellRenderer<TData = any, TValue = any> = ComponentType<CellRendererProps<TData, TValue>>;
export type CellEditor<TData = any, TValue = any> = BuiltInEditor | ComponentType<CellEditorProps<TData, TValue>>;

export interface ColDef<TData = any, TValue = any> extends Omit<CoreColDef<TData, TValue>, 'cellRenderer' | 'cellEditor'> {
  /** A component that draws the cell. */
  cellRenderer?: CellRenderer<TData, TValue>;
  /**
   * How the cell is edited: 'text', 'number', 'date', 'select', 'checkbox', 'largeText',
   * or a component. 'select' reads its options from `cellEditorParams.values`.
   */
  cellEditor?: CellEditor<TData, TValue>;
}

export interface ColGroupDef<TData = any> extends Omit<CoreColGroupDef<TData>, 'children'> {
  children: (ColDef<TData> | ColGroupDef<TData>)[];
}

export type GridTheme = 'light' | 'dark' | 'auto';
export type GridDensity = 'compact' | 'standard' | 'comfortable';

export interface DataGridProps<TData = any>
  extends Omit<GridOptions<TData>, 'columnDefs' | 'defaultColDef' | 'columnTypes' | 'autoGroupColumnDef'> {
  columnDefs: (ColDef<TData> | ColGroupDef<TData>)[];
  defaultColDef?: ColDef<TData>;
  columnTypes?: Record<string, ColDef<TData>>;
  autoGroupColumnDef?: ColDef<TData>;

  /** Draws the detail row of a master row, when `masterDetail` is on. */
  detailRenderer?: ComponentType<DetailRendererProps<TData>>;

  className?: string;
  style?: CSSProperties;
  /** 'auto' follows the system setting. Default 'light'. */
  theme?: GridTheme;
  /** Sets the default row and header heights. Default 'standard'. */
  density?: GridDensity;
  /** Grows to fit every row, without a vertical scrollbar. Use for small sets of rows. */
  autoHeight?: boolean;
  /** Shows row counts and the totals of the selected cells under the grid. */
  statusBar?: boolean;
  /** Shown in place of the built-in message while `loading` is true. */
  loadingOverlay?: ReactNode;
  /** Shown in place of the built-in message when there are no rows. */
  noRowsOverlay?: ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}
