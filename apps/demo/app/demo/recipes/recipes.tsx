'use client';

import { DataGrid, type ColDef, type DetailRendererProps, type GridApi, type RowNode } from '@gridfold/react';
import { useEffect, useRef, useState } from 'react';
import { useDocsTheme } from '../../site/scheme';
import { Stage } from '../stage';
import { EFFORTS, formatMinutes, RECIPES, type Ingredient, type Recipe } from './data';

const INGREDIENT_COLUMNS: ColDef<Ingredient>[] = [
  { field: 'name', headerName: 'Ingredient', flex: 1, minWidth: 150 },
  { field: 'amount', headerName: 'Amount', width: 110 },
];
const INGREDIENT_DEFAULTS: ColDef<Ingredient> = { suppressHeaderMenuButton: true, sortable: false };

function RecipeCard({ data }: DetailRendererProps<Recipe>) {
  const theme = useDocsTheme();
  return (
    <div className="recipe">
      <DataGrid<Ingredient>
        columnDefs={INGREDIENT_COLUMNS}
        defaultColDef={INGREDIENT_DEFAULTS}
        rowData={data.ingredients}
        autoHeight
        density="compact"
        theme={theme}
        aria-label={`Ingredients for ${data.name}`}
      />
      <ol>
        {data.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  );
}

/** Tall enough for the longest list of ingredients, and for the steps under them on a phone. */
const cardHeight = ({ node }: { node: RowNode<Recipe> }) =>
  node.kind === 'detail' ? (window.innerWidth < 700 ? 480 : 250) : undefined;

const COLUMNS: ColDef<Recipe>[] = [
  { field: 'name', headerName: 'Recipe', width: 240, flex: 1, minWidth: 190, showDetailToggle: true },
  { field: 'course', headerName: 'Course', width: 140, filter: 'set' },
  { field: 'from', headerName: 'From', width: 170, filter: 'set' },
  { field: 'minutes', headerName: 'Time', width: 130, cellDataType: 'number', valueFormatter: (p) => formatMinutes(p.value) },
  { field: 'serves', headerName: 'Serves', width: 110, cellDataType: 'number' },
  {
    field: 'effort',
    headerName: 'Effort',
    width: 150,
    filter: 'set',
    filterParams: { values: [...EFFORTS], sortValues: false },
    comparator: (a, b) => EFFORTS.indexOf(a) - EFFORTS.indexOf(b),
  },
  { field: 'vegetarian', headerName: 'Vegetarian', width: 130, cellDataType: 'boolean' },
];
const DEFAULTS: ColDef<Recipe> = { sortable: true, resizable: true, filter: true, floatingFilter: true };

export function Recipes() {
  const api = useRef<GridApi<Recipe>>(null);
  const theme = useDocsTheme();
  const [search, setSearch] = useState('');

  useEffect(() => api.current?.setDetailExpanded('2', true), []);

  return (
    <Stage
      title="Recipes"
      text="Open a row with the arrow beside its name. Under it is anything you like: here, a second grid and the steps."
      controls={
        <label className="grid-search">
          <span className="visually-hidden">Search every column</span>
          <input type="search" value={search} placeholder="Soup, Italy, easy…" onChange={(e) => setSearch(e.target.value)} />
        </label>
      }
    >
      <DataGrid<Recipe>
        ref={api}
        aria-label="Recipes"
        columnDefs={COLUMNS}
        defaultColDef={DEFAULTS}
        rowData={RECIPES}
        getRowId={(params) => params.data.id}
        theme={theme}
        quickFilterText={search}
        masterDetail
        detailRenderer={RecipeCard}
        getRowHeight={cardHeight}
        cellSelection
        contextMenu
        statusBar
      />
    </Stage>
  );
}
