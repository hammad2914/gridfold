'use client';

import { DataGrid, type ColDef } from '@gridfold/react';
import { useDocsTheme } from '../site/scheme'; // docs-only

const lessons = [
  { id: 1, day: 'Monday', time: '09:00', lesson: 'Maths', room: 'Lab' },
  { id: 2, day: 'Monday', time: '10:00', lesson: 'Art', room: 'Hall' },
  { id: 3, day: 'Monday', time: '11:00', lesson: 'Music', room: 'Hall' },
  { id: 4, day: 'Tuesday', time: '09:00', lesson: 'Dance', room: 'Hall' },
  { id: 5, day: 'Tuesday', time: '10:00', lesson: 'Science', room: 'Lab' },
  { id: 6, day: 'Wednesday', time: '09:00', lesson: 'History', room: 'Library' },
  { id: 7, day: 'Wednesday', time: '10:00', lesson: 'Reading', room: 'Library' },
];
type Lesson = (typeof lessons)[number];

const columns: ColDef<Lesson>[] = [
  // Equal days that follow each other share a cell. Edit one, and its rows change together.
  { field: 'day', width: 140, spanRows: true, editable: true },
  { field: 'time', width: 100 },
  { field: 'lesson', flex: 1, minWidth: 120, editable: true },
  {
    field: 'room',
    width: 130,
    // The hall is used last on Monday and first on Tuesday. A cell of its own for each day.
    spanRows: (p) => p.value === p.nextValue && p.data.day === p.nextData.day,
  },
];

export default function SpanningRows() {
  const theme = useDocsTheme(); // docs-only
  return (
    <div style={{ height: 320 }}>
      <DataGrid theme={theme} columnDefs={columns} rowData={lessons} getRowId={(row) => row.data.id} cellSelection />
    </div>
  );
}
