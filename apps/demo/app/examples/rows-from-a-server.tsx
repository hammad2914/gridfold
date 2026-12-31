'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useState } from 'react';
import { useDocsTheme } from '../site/scheme'; // docs-only
import { dollars, type Person } from './people';
// Your own request goes here. This one answers from a list of 5,000 people, after a short wait.
import { askServer } from './people-server';

const columns: ColDef<Person>[] = [
  { field: 'name', flex: 1, minWidth: 150 },
  { field: 'department', width: 150 },
  { field: 'salary', cellDataType: 'number', valueFormatter: (p) => dollars(p.value) },
];

export default function ServerGrid() {
  const theme = useDocsTheme(); // docs-only
  const [search, setSearch] = useState('');
  return (
    <>
      <label>
        Search <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <div style={{ height: 380, marginTop: 12 }}>
        <DataGrid
          theme={theme}
          columnDefs={columns}
          loadRows={askServer}
          getRowId={(row) => row.data.id}
          quickFilterText={search}
          statusBar
        />
      </div>
    </>
  );
}
