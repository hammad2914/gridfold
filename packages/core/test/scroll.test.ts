import { describe, expect, it } from 'vitest';
import { maxScrollHeight, ScrollMap, type ScrollPosition } from '../src';

const VIEW = 600;
const ROWS = 36_000_000;
const map = new ScrollMap(ROWS, VIEW);
const offsetOf = (p: ScrollPosition) => p.scrollTop + p.shift;

describe('scrolling through more rows than an element can hold', () => {
  it('leaves rows that fit alone', () => {
    const plain = new ScrollMap(100_000, VIEW);
    expect([plain.scaled, plain.height]).toEqual([false, 100_000]);
    expect(plain.moved({ scrollTop: 0, shift: 0 }, 90_000)).toEqual({ scrollTop: 90_000, shift: 0 });
    expect(plain.place(5_000)).toEqual({ scrollTop: 5_000, shift: 0 });
    expect(new ScrollMap(ROWS, VIEW, { limit: Infinity }).scaled).toBe(false);
  });

  it('reaches the first and the last row, and maps there and back', () => {
    expect(map.height).toBeLessThan(ROWS);
    expect(map.toOffset(0)).toBe(0);
    expect(map.toOffset(map.maxScrollTop)).toBe(ROWS - VIEW);
    let before = -1;
    for (let i = 0; i <= 200; i++) {
      const offset = ((ROWS - VIEW) * i) / 200;
      const scrollTop = map.toScrollTop(offset);
      expect(scrollTop).toBeGreaterThan(before);
      expect(map.toOffset(scrollTop)).toBeCloseTo(offset, 3);
      before = scrollTop;
    }
  });

  it('moves pixel by pixel for a small movement, and by the scale for a leap', () => {
    const middle = map.place(ROWS / 2);
    expect(offsetOf(middle)).toBe(ROWS / 2);
    expect(offsetOf(map.moved(middle, middle.scrollTop + 100))).toBe(ROWS / 2 + 100);
    const leapt = map.moved(middle, map.maxScrollTop);
    expect(offsetOf(leapt)).toBe(ROWS - VIEW);
    expect(offsetOf(map.moved(leapt, 0))).toBe(0);
  });

  it('never runs out of room while scrolling step by step, either way', () => {
    for (const step of [-500, 500]) {
      let position = map.place(ROWS / 2);
      let expected = ROWS / 2;
      while (expected > 0 && expected < ROWS - VIEW) {
        expected = Math.min(Math.max(0, expected + step), ROWS - VIEW);
        const scrollTop = Math.min(Math.max(0, position.scrollTop + step), map.maxScrollTop);
        const wanted = offsetOf(position) + step;
        position = map.moved(position, scrollTop);
        // The element may stop short at its end; the next step carries on from there.
        expect(Math.abs(offsetOf(position) - Math.min(Math.max(0, wanted), ROWS - VIEW))).toBeLessThanOrEqual(500);
        expected = offsetOf(position);
        expect(position.scrollTop).toBeGreaterThanOrEqual(0);
        expect(position.scrollTop).toBeLessThanOrEqual(map.maxScrollTop);
      }
      expect(expected).toBe(step < 0 ? 0 : ROWS - VIEW);
    }
  });

  it('stays under what a browser can draw on a dense or zoomed display', () => {
    for (const ratio of [0.5, 1, 2, 3, 6, 10]) {
      expect(maxScrollHeight(ratio) * Math.max(1, ratio)).toBeLessThan(33_500_000);
      // What Chromium and Safari allow at six times the size, which they may not report.
      expect(maxScrollHeight(ratio)).toBeLessThan(5_592_405);
    }
  });

  it('tells the slowest drag of the scrollbar from scrolling, whatever the display', () => {
    for (const devicePixelRatio of [1, 2, 3]) {
      for (const trackHeight of [150, 600, 2_000]) {
        const held = new ScrollMap(ROWS, trackHeight - 100, { trackHeight, devicePixelRatio });
        expect(held.heldLeap).toBeLessThan((0.5 * held.height) / trackHeight / devicePixelRatio);
        // The arrows at the ends of a scrollbar move it by about 40 pixels.
        expect(held.heldLeap).toBeGreaterThan(40);
      }
    }
  });

  it('scrolls as far as it was asked to when many movements arrive as one', () => {
    const middle = map.place(ROWS / 2);
    expect(offsetOf(map.moved(middle, middle.scrollTop + 9_000, map.leap + 9_000))).toBe(ROWS / 2 + 9_000);
    expect(offsetOf(map.moved(middle, middle.scrollTop + 9_000))).toBeGreaterThan(ROWS / 2 + 20_000);
  });

  it('lets a browser bounce past its ends', () => {
    expect(map.moved({ scrollTop: 0, shift: 0 }, -40)).toEqual({ scrollTop: -40, shift: 0 });
    const end = map.place(ROWS);
    expect(map.moved(end, end.scrollTop + 40)).toEqual({ scrollTop: end.scrollTop + 40, shift: end.shift });
  });
});
