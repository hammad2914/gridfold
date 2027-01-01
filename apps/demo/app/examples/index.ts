import type { ComponentType } from 'react';
import Columns from './columns';
import Editing from './editing';
import Features from './features';
import Filtering from './filtering';
import GridApiExample from './grid-api';
import Grouping from './grouping';
import Locale from './locale';
import MasterDetail from './master-detail';
import Pagination from './pagination';
import PinnedRows from './pinned-rows';
import QuickStart from './quick-start';
import RightToLeft from './right-to-left';
import RowsFromAServer from './rows-from-a-server';
import Selection from './selection';
import SpanningRows from './spanning-rows';
import Theming from './theming';
import Transactions from './transactions';

/**
 * The live examples of the documentation. A page shows one with `{{example name}}`: the name is the
 * file's name, and the page prints that same file as the code.
 */
export const EXAMPLES: Record<string, { title: string; Component: ComponentType }> = {
  'quick-start': { title: 'Your first grid', Component: QuickStart },
  features: { title: 'Filters, editing and a status bar', Component: Features },
  'grid-api': { title: 'Buttons that call the API', Component: GridApiExample },
  columns: { title: 'Header groups, a pinned column and computed values', Component: Columns },
  'spanning-rows': { title: 'A week in which days share a cell', Component: SpanningRows },
  transactions: { title: 'Adding, changing and removing rows', Component: Transactions },
  'pinned-rows': { title: 'Rows that stay in place, and a total', Component: PinnedRows },
  pagination: { title: 'Pages of five rows', Component: Pagination },
  'rows-from-a-server': { title: '5,000 rows, fetched as you scroll', Component: RowsFromAServer },
  filtering: { title: 'Column filters and a search box', Component: Filtering },
  grouping: { title: 'Groups with averages and totals', Component: Grouping },
  editing: { title: 'Editors, undo and the change event', Component: Editing },
  selection: { title: 'Rows, cell ranges, fill and the right-click menu', Component: Selection },
  'master-detail': { title: 'A grid inside each row', Component: MasterDetail },
  theming: { title: 'Theme, density and your own colours', Component: Theming },
  locale: { title: 'The grid in German', Component: Locale },
  'right-to-left': { title: 'The grid in Urdu', Component: RightToLeft },
};
