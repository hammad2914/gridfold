/**
 * Tallest a scrolled element is made, in pixels. Firefox stops at 17.9 million. Other browsers stop at
 * 33.5 million pixels of the screen, of which one pixel of a page takes several when the display is a
 * dense one or the page is zoomed in. Safari does not tell a page about its zoom, and no browser counts
 * the CSS `zoom` property in its pixel ratio, so there is room for a page six times its size as well.
 */
export function maxScrollHeight(devicePixelRatio = 1): number {
  return Math.min(5_000_000, Math.floor(30_000_000 / Math.max(1, devicePixelRatio)));
}

export interface ScrollMapOptions {
  /** Tallest the element may be. */
  limit?: number;
  /** Height of the scrollbar's track, when it is taller than the part of the view that shows rows. */
  trackHeight?: number;
  devicePixelRatio?: number;
}

/** Where a view is: the element's own scroll position, and how much further down the rows it stands. */
export interface ScrollPosition {
  scrollTop: number;
  /** Added to `scrollTop`, gives the offset into the rows. Always 0 when the rows fit in one element. */
  shift: number;
}

/**
 * Maps the scroll position of an element of limited height to an offset into rows that may be taller.
 *
 * Small movements go through the rows pixel by pixel, and only a leap, such as dragging the scrollbar,
 * uses the scale. The start and the end of the rows are not scaled at all, so both can be reached.
 */
export class ScrollMap {
  /** Height to give the element that holds the rows. */
  readonly height: number;
  /** Whether the rows are taller than the element. */
  readonly scaled: boolean;
  /** Longest movement that still counts as scrolling through the rows. */
  readonly leap: number;
  /** The same while the scrollbar is held: less than the least that dragging it can move. */
  readonly heldLeap: number;
  readonly maxScrollTop: number;
  readonly maxOffset: number;
  private readonly edge: number;
  private readonly ratio: number;

  constructor(contentHeight: number, viewHeight: number, options: ScrollMapOptions = {}) {
    const { trackHeight = viewHeight, devicePixelRatio = 1 } = options;
    const limit = options.limit ?? maxScrollHeight(devicePixelRatio);
    this.height = Math.min(contentHeight, limit);
    this.scaled = contentHeight > limit;
    this.maxScrollTop = Math.max(0, this.height - viewHeight);
    this.maxOffset = Math.max(0, contentHeight - viewHeight);
    // What one pixel on the scrollbar moves. A dense display can move it by part of a pixel.
    const step = this.height / Math.max(1, trackHeight);
    this.leap = Math.max(viewHeight, 0.3 * step);
    this.heldLeap = (0.3 * step) / Math.max(1, devicePixelRatio);
    this.edge = this.maxScrollTop / 10;
    const middle = this.maxScrollTop - 2 * this.edge;
    this.ratio = middle > 0 ? (this.maxOffset - 2 * this.edge) / middle : 1;
  }

  /** The offset into the rows that a place on the scrollbar stands for. */
  toOffset(scrollTop: number): number {
    if (scrollTop <= this.edge) return scrollTop;
    const fromEnd = this.maxScrollTop - scrollTop;
    if (fromEnd <= this.edge) return this.maxOffset - fromEnd;
    return this.edge + (scrollTop - this.edge) * this.ratio;
  }

  /** The place on the scrollbar that stands for an offset into the rows. */
  toScrollTop(offset: number): number {
    if (offset <= this.edge) return offset;
    const fromEnd = this.maxOffset - offset;
    if (fromEnd <= this.edge) return this.maxScrollTop - fromEnd;
    return this.edge + (offset - this.edge) / this.ratio;
  }

  /** The position that shows an offset, with the scrollbar where it belongs. */
  place(offset: number): ScrollPosition {
    const y = Math.min(Math.max(0, offset), this.maxOffset);
    // Whole pixels, so text stays sharp.
    const shift = Math.round(y - this.toScrollTop(y));
    return { scrollTop: y - shift, shift };
  }

  /**
   * The position after the element has scrolled. When its `scrollTop` is not the one passed in, the
   * element has run out of room before the rows have, and has to be moved there. Pass `leap` when more
   * is known about the movement than its length.
   */
  moved(from: ScrollPosition, scrollTop: number, leap = this.leap): ScrollPosition {
    if (!this.scaled) return { scrollTop, shift: 0 };
    if (Math.abs(scrollTop - from.scrollTop) > leap) {
      return { scrollTop, shift: Math.round(this.toOffset(scrollTop) - scrollTop) };
    }
    const offset = scrollTop + from.shift;
    const atStart = scrollTop <= 0;
    const atEnd = scrollTop >= this.maxScrollTop - 1;
    if ((atStart && offset > 1) || (atEnd && offset < this.maxOffset - 2)) return this.place(offset);
    // A browser may bounce past its own ends; that is not running past the rows.
    if (!atStart && !atEnd && (offset < 0 || offset > this.maxOffset)) return this.place(offset);
    return { scrollTop, shift: from.shift };
  }
}
