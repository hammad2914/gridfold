import type { Column, DisplayedColumns, PinnedSide } from '@gridfold/core';

/** One of the three parts of the grid: the columns pinned to a side, or the ones between them. */
export interface Section {
  side: PinnedSide;
  columns: Column[];
  width: number;
  className: string;
}

/** The parts of the grid in reading order. A side without columns is left out. */
export function sectionsOf(displayed: DisplayedColumns): Section[] {
  const pinned = (side: 'left' | 'right', edge: 'start' | 'end'): Section[] =>
    displayed[side].length === 0
      ? []
      : [
          {
            side,
            columns: displayed[side],
            width: side === 'left' ? displayed.leftWidth : displayed.rightWidth,
            className: `gf-pinned gf-pinned-${side} gf-pinned-${edge}`,
          },
        ];
  const [start, end] = displayed.rtl ? (['right', 'left'] as const) : (['left', 'right'] as const);
  return [
    ...pinned(start, 'start'),
    { side: null, columns: displayed.center, width: displayed.centerWidth, className: 'gf-center' },
    ...pinned(end, 'end'),
  ];
}

/** How far an element is scrolled from where its lines start. From right to left, browsers count down from 0. */
export function scrolledBy(el: Element, rtl: boolean): number {
  return Math.max(0, rtl ? -el.scrollLeft : el.scrollLeft);
}

/** Scrolls an element to a distance from where its lines start. */
export function scrollAcross(el: Element, distance: number, rtl: boolean): void {
  el.scrollLeft = rtl ? -distance : distance;
}
