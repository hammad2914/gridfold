const pathCache = new Map<string, string[]>();
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function splitPath(path: string): string[] {
  let parts = pathCache.get(path);
  if (!parts) {
    parts = path.split('.');
    pathCache.set(path, parts);
  }
  return parts;
}

/** Reads `a.b.c` from an object. */
export function getPath(obj: unknown, path: string): unknown {
  if (obj == null) return undefined;
  if (path.indexOf('.') === -1) return (obj as Record<string, unknown>)[path];
  const parts = splitPath(path);
  let cur: any = obj;
  for (let i = 0; i < parts.length; i++) {
    if (cur == null) return undefined;
    cur = cur[parts[i]!];
  }
  return cur;
}

/** Writes `a.b.c` on an object, creating the objects in between. */
export function setPath(obj: unknown, path: string, value: unknown): void {
  if (obj == null || typeof obj !== 'object') return;
  const parts = splitPath(path);
  let cur: any = obj;
  for (let i = 0; i < parts.length; i++) {
    const key = parts[i]!;
    if (UNSAFE_KEYS.has(key)) return;
    if (i === parts.length - 1) {
      cur[key] = value;
      return;
    }
    if (cur[key] == null || typeof cur[key] !== 'object') cur[key] = {};
    cur = cur[key];
  }
}

export function isBlank(value: unknown): boolean {
  return value == null || value === '' || (typeof value === 'number' && Number.isNaN(value));
}

/** The text a value is grouped and set-filtered by. Blank values share the key ''. */
export function toKey(value: unknown): string {
  if (isBlank(value)) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  return String(value);
}

export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isNaN(value) ? null : value;
  if (typeof value === 'string') {
    const text = value.trim();
    if (text === '') return null;
    const n = Number(text);
    return Number.isNaN(n) ? null : n;
  }
  if (typeof value === 'bigint') return Number(value);
  return null;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** The local calendar day of a value as `yyyy-mm-dd`, or null. */
export function toDateKey(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value === 'string') {
    // A leading ISO date is taken as written, so time zones cannot shift the day.
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : toDateKey(parsed);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }
  if (typeof value === 'number') return toDateKey(new Date(value));
  return null;
}

const collator =
  typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

/** Orders blanks first, then numbers, dates and booleans by value, and anything else as text. */
export function defaultComparator(a: unknown, b: unknown): number {
  const aBlank = isBlank(a);
  const bBlank = isBlank(b);
  if (aBlank || bBlank) return aBlank === bBlank ? 0 : aBlank ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'boolean' && typeof b === 'boolean') return a === b ? 0 : a ? 1 : -1;
  const sa = String(a);
  const sb = String(b);
  if (collator) return collator.compare(sa, sb);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a == null && b == null) return true;
  return false;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** `firstName` and `owner.first_name` become `First Name`. */
export function humanize(field: string): string {
  const last = field.slice(field.lastIndexOf('.') + 1);
  const spaced = last
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
  return spaced.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Remembers the last result, and returns it again while every argument is identical. */
export function memoLast<A extends readonly unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let lastArgs: A | null = null;
  let lastResult!: R;
  return (...args: A): R => {
    if (lastArgs && lastArgs.length === args.length) {
      let same = true;
      for (let i = 0; i < args.length; i++) {
        if (!Object.is(args[i], lastArgs[i])) {
          same = false;
          break;
        }
      }
      if (same) return lastResult;
    }
    lastResult = fn(...args);
    lastArgs = args;
    return lastResult;
  };
}

export function defaultFormat(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isNaN(value) ? '' : String(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString();
  if (Array.isArray(value)) return value.map(defaultFormat).join(', ');
  return String(value);
}
