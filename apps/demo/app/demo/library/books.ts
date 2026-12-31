import type { LoadRowsRequest, LoadRowsResult } from '@gridfold/react';

export interface Book {
  id: number;
  title: string;
  author: string;
  subject: string;
  language: string;
  year: number;
  pages: number;
  loans: number;
}

/** The part of a request that can be sent somewhere else. */
export type BookQuestion = Pick<
  LoadRowsRequest<Book>,
  'startRow' | 'endRow' | 'sortModel' | 'filterModel' | 'quickFilterText'
>;
export type BookAnswer = Required<LoadRowsResult<Book>>;

export const BOOK_COUNT = 1_000_000;

export const SUBJECTS = ['Art', 'Cooking', 'Gardens', 'History', 'Music', 'Nature', 'Poetry', 'Science', 'Stories', 'Travel'];
export const LANGUAGES = ['Arabic', 'English', 'French', 'German', 'Hindi', 'Italian', 'Japanese', 'Spanish', 'Swahili', 'Urdu'];
