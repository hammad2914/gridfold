/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rgb = [number, number, number];

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

/** The custom properties a theme sets, read from the first rule that starts with `selector`. */
function theme(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start).toBeGreaterThan(-1);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries(Array.from(block.matchAll(/(--gf-[\w-]+):\s*([^;]+);/g), (m) => [m[1]!, m[2]!]));
}

function hex(color: string): Rgb {
  expect(color).toMatch(/^#[0-9a-f]{6}$/i);
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Rgb;
}

/** Lays a translucent `rgba()` colour over a solid one. */
function over(color: string, under: Rgb): Rgb {
  const [r, g, b, alpha] = color.match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  return [r, g, b].map((channel, i) => channel * alpha + under[i]! * (1 - alpha)) as Rgb;
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio, from 1 to 21. Small text needs 4.5. */
function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

describe('text contrast', () => {
  const themes = {
    light: theme(':where(.gf-grid, .gf-popover-root) {'),
    dark: theme(":where(.gf-grid[data-gf-theme='dark']"),
    'auto in the dark': theme(":where(.gf-grid[data-gf-theme='auto']"),
  };

  for (const [name, colors] of Object.entries(themes)) {
    it(`keeps text readable on every row and in a cell range: ${name}`, () => {
      for (const row of ['--gf-bg', '--gf-row-hover-bg', '--gf-group-bg', '--gf-selected-bg', '--gf-selected-hover-bg']) {
        const plain = hex(colors[row]!);
        const inRange = over(colors['--gf-range-bg']!, plain);
        for (const text of ['--gf-fg', '--gf-muted', '--gf-accent']) {
          const ink = hex(colors[text]!);
          expect(contrast(ink, plain), `${text} on ${row}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(ink, inRange), `${text} in a range on ${row}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }
});
