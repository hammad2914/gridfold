import type { LoadRowsRequest, LoadRowsResult } from '@gridfold/react';
import { DEPARTMENTS, people, type Person } from './people';

/** 5,000 people. A real server has them in a database, and the browser never sees them all. */
const everyone: Person[] = Array.from({ length: 5_000 }, (_, i) => {
  const like = people[i % people.length]!;
  return {
    ...like,
    id: `s${i + 1}`,
    name: `${like.name} ${i + 1}`,
    department: DEPARTMENTS[(i * 7) % DEPARTMENTS.length]!,
    salary: 42_000 + ((i * 7_919) % 90) * 1_000,
  };
});

/** Stands in for a server: it sorts, searches, and answers after a moment with the rows asked for. */
export async function askServer(request: LoadRowsRequest<Person>): Promise<LoadRowsResult<Person>> {
  await new Promise((resolve) => setTimeout(resolve, 400));

  const word = request.quickFilterText.toLowerCase();
  const found = everyone.filter((p) => `${p.name} ${p.department}`.toLowerCase().includes(word));

  const [first] = request.sortModel;
  if (first) {
    const field = first.colId as 'name' | 'department' | 'salary';
    const way = first.sort === 'asc' ? 1 : -1;
    found.sort((a, b) => (a[field] < b[field] ? -way : a[field] > b[field] ? way : 0));
  }
  return { rows: found.slice(request.startRow, request.endRow), rowCount: found.length };
}
