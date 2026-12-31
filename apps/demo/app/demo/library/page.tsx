import type { Metadata } from 'next';
import { Library } from './library';

export const metadata: Metadata = {
  title: 'Library demo',
  description: 'A catalogue of 1,000,000 books that is never downloaded whole: the grid fetches the rows as they come into view.',
};

export default function LibraryPage() {
  return <Library />;
}
