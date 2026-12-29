/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rgb = [number, number, number];

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

/** The custom properties set by the first rule whose selector holds this text. */
function theme(selector: string): Map<string, string> {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`No rule for ${selector}`);
  const rule = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map(Array.from(rule.matchAll(/(--gf-[\w-]+):\s*([^;]+);/g), (m) => [m[1]!, m[2]!]));
}

const light = theme(':where(.gf-grid, .gf-popover-root)');
const dark = theme(".gf-grid[data-gf-theme='dark']");
const auto = theme(".gf-grid[data-gf-theme='auto']");

/** A colour as it looks over an opaque one. Reads `#rrggbb`, `rgba(r, g, b, a)` and `var(--gf-…)`. */
function paint(colors: Map<string, string>, name: string, under: Rgb = [0, 0, 0]): Rgb {
  const value = colors.get(name) ?? light.get(name) ?? '';
  const reference = /^var\((--gf-[\w-]+)\)$/.exec(value);
  if (reference) return paint(colors, reference[1]!, under);
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16)];
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(value);
  if (!rgba) throw new Error(`Cannot read ${name}: ${value}`);
  const alpha = Number(rgba[4]);
  const over = (channel: 0 | 1 | 2) => Number(rgba[channel + 1]) * alpha + under[channel] * (1 - alpha);
  return [over(0), over(1), over(2)];
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of WCAG 2, from 1 to 21. */
function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const texts = ['--gf-fg', '--gf-muted', '--gf-accent'];
const rows = [
  '--gf-bg',
  '--gf-row-odd-bg',
  '--gf-row-hover-bg',
  '--gf-group-bg',
  '--gf-selected-bg',
  '--gf-selected-hover-bg',
];

describe('theme colours', () => {
  // 4.5 is what WCAG 2 asks of text this size at level AA.
  describe.each([
    ['light', light],
    ['dark', dark],
  ])('%s', (_name, colors) => {
    it.each(rows)('keeps text readable on %s, in and out of a cell range', (row) => {
      const plain = paint(colors, row);
      const inRange = paint(colors, '--gf-range-bg', plain);
      for (const text of texts) {
        expect(contrast(paint(colors, text), plain), text).toBeGreaterThanOrEqual(4.5);
        expect(contrast(paint(colors, text), inRange), `${text} in a range`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  it('are the same in the dark theme and in the system theme when it is dark', () => {
    expect(auto).toEqual(dark);
  });
});
