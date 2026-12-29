// This entry is a client module, and a client module cannot `export *` from another one and still
// be imported from a Next.js server component. So the core's types come through whole, and its
// values are named one by one. Anything else is in '@gridfold/core'.
export type * from '@gridfold/core';
export {
  GROUP_COLUMN_ID,
  SELECTION_COLUMN_ID,
  aggFunctions,
  defaultComparator,
  defaultLocaleText,
} from '@gridfold/core';

export { DataGrid } from './DataGrid';
export type {
  CellEditor,
  CellEditorProps,
  CellRenderer,
  CellRendererProps,
  ColDef,
  ColGroupDef,
  DataGridProps,
  DetailRendererProps,
  GridDensity,
  GridTheme,
} from './types';
