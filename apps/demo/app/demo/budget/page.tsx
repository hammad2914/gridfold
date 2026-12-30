import type { Metadata } from 'next';
import { Budget } from './budget';

export const metadata: Metadata = {
  title: 'Budget demo',
  description: 'A year of spending in a small café, to type in like a spreadsheet: totals follow, and months over the limit are marked.',
};

export default function BudgetPage() {
  return <Budget />;
}
