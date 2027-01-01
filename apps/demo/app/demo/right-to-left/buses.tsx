'use client';

import { DataGrid, type ColDef, type ColGroupDef } from '@gridfold/react';
import { useMemo, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { Select } from '../../site/select';
import { Stage } from '../stage';
import { cityNames, comfortNames, makeBuses, type Bus, type Language } from './data';
import { urdu } from './urdu';

const LANGUAGES = [
  { value: 'ur', label: 'اردو' },
  { value: 'en', label: 'English' },
] as const;

const WORDS = {
  ur: {
    bus: 'بس نمبر',
    trip: 'سفر',
    from: 'روانگی کا شہر',
    to: 'منزل',
    date: 'تاریخ',
    departs: 'وقت',
    minutes: 'دورانیہ',
    ticket: 'ٹکٹ',
    comfort: 'درجہ',
    fare: 'کرایہ',
    seats: 'خالی نشستیں',
    meal: 'کھانا',
  },
  en: {
    bus: 'Bus',
    trip: 'Trip',
    from: 'From',
    to: 'To',
    date: 'Date',
    departs: 'Departs',
    minutes: 'Takes',
    ticket: 'Ticket',
    comfort: 'Class',
    fare: 'Fare',
    seats: 'Seats left',
    meal: 'Meal',
  },
};

// A fixed locale, so the server and the browser write the same text.
const whole = new Intl.NumberFormat('en-US');

function length(minutes: number, language: Language): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return language === 'ur'
    ? `${hours} گھنٹے${rest ? ` ${rest} منٹ` : ''}`
    : `${hours} h${rest ? ` ${rest} min` : ''}`;
}

function columnsFor(language: Language): (ColDef<Bus> | ColGroupDef<Bus>)[] {
  const words = WORDS[language];
  const cities = { values: cityNames(language) };
  return [
    // `true` is the side the grid starts from: the right in Urdu, the left in English.
    { field: 'id', headerName: words.bus, width: 130, pinned: true },
    {
      groupId: 'trip',
      headerName: words.trip,
      children: [
        { field: 'from', headerName: words.from, width: 160, filter: 'set', filterParams: cities },
        { field: 'to', headerName: words.to, width: 160, filter: 'set', filterParams: cities },
        { field: 'date', headerName: words.date, width: 150, cellDataType: 'date', editable: true },
        { field: 'departs', headerName: words.departs, width: 120 },
        {
          field: 'minutes',
          headerName: words.minutes,
          width: 170,
          cellDataType: 'number',
          valueFormatter: (p) => length(p.value, language),
        },
      ],
    },
    {
      groupId: 'ticket',
      headerName: words.ticket,
      children: [
        {
          field: 'comfort',
          headerName: words.comfort,
          width: 140,
          filter: 'set',
          editable: true,
          cellEditor: 'select',
          cellEditorParams: { values: comfortNames(language) },
        },
        {
          field: 'fare',
          headerName: words.fare,
          width: 150,
          cellDataType: 'number',
          editable: true,
          valueFormatter: (p) =>
            p.value == null ? '' : language === 'ur' ? `${whole.format(p.value)} روپے` : `Rs ${whole.format(p.value)}`,
        },
        { field: 'seats', headerName: words.seats, width: 150, cellDataType: 'number', editable: true },
        { field: 'meal', headerName: words.meal, width: 110, cellDataType: 'boolean', editable: true },
      ],
    },
  ];
}
const DEFAULTS: ColDef<Bus> = { sortable: true, resizable: true, filter: true, floatingFilter: true };
const SELECTION = { mode: 'multiple' } as const;
const NO_TEXT = {};

export function Buses() {
  const theme = useDocsTheme();
  const [language, setLanguage] = useState<Language>('ur');
  const columns = useMemo(() => columnsFor(language), [language]);
  const rows = useMemo(() => makeBuses(language), [language]);

  return (
    <Stage
      title="Right to left"
      text="Buses in Urdu, so the grid runs the other way: columns, scrolling, arrow keys and menus. Switch the language to turn it around."
      controls={<Select labelInside label="Language" value={language} choices={LANGUAGES} onChange={setLanguage} />}
    >
      <DataGrid<Bus>
        aria-label="Right to left"
        rtl={language === 'ur'}
        localeText={language === 'ur' ? urdu : NO_TEXT}
        columnDefs={columns}
        defaultColDef={DEFAULTS}
        rowData={rows}
        getRowId={(params) => params.data.id}
        groupHeaderHeight={32}
        theme={theme}
        rowSelection={SELECTION}
        cellSelection
        fillHandle
        contextMenu
        statusBar
        pagination
        pageSize={100}
      />
    </Stage>
  );
}
