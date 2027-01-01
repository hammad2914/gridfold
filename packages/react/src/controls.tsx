import {
  calendarRows,
  formatText,
  isSameCalendarCell,
  moveInCalendar,
  parseDateKey,
  toDateKey,
  type CalendarView,
} from '@gridfold/core';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { cx, useGrid, useIsomorphicLayoutEffect } from './context';
import { BackIcon, CalendarIcon, CheckIcon, ChevronDownIcon, ForwardIcon } from './icons';
import { Popover } from './Popover';

/** Keeps focus where it is: in Safari a press on a button would take it away from everything. */
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

/* ------------------------------------------------------------------ */
/* A list to choose one thing from                                     */
/* ------------------------------------------------------------------ */

/** Letters typed within this time of each other are one search. */
const TYPING_PAUSE = 600;
const PAGE = 8;

interface DropdownProps {
  labels: readonly string[];
  /** The place of the chosen label, or -1 when none is chosen. */
  index: number;
  onPick: (index: number) => void;
  /** The name of the control. */
  label: string;
  className?: string;
  /** Takes the focus and shows the list as soon as it is drawn. */
  openAtOnce?: boolean;
  /** The first letters looked for, when a key press is what drew this. */
  initialSearch?: string;
  /** Called when Escape closes the list. */
  onEscape?: () => void;
}

/** A button that shows a list. Focus stays on the button, and the arrow keys move through the list. */
export function Dropdown({
  labels,
  index,
  onPick,
  label,
  className,
  openAtOnce = false,
  initialSearch,
  onEscape,
}: DropdownProps) {
  const id = useId();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(openAtOnce);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const find = (search: string, from: number): number => {
    for (let i = 0; i < labels.length; i++) {
      const at = (from + i) % labels.length;
      if (labels[at]!.toLowerCase().startsWith(search)) return at;
    }
    return -1;
  };
  const [active, setActive] = useState(() => {
    const found = initialSearch ? find(initialSearch.toLowerCase(), 0) : -1;
    return found === -1 ? index : found;
  });

  useEffect(() => {
    if (openAtOnce) button?.focus({ preventScroll: true });
  }, [openAtOnce, button]);

  // Only the list scrolls to show the active choice, never the page behind it.
  useIsomorphicLayoutEffect(() => {
    const list = listRef.current;
    const option = list?.children[active] as HTMLElement | undefined;
    if (!open || !list || !option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    const bottom = option.offsetTop + option.offsetHeight;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [open, active, button]);

  const show = () => {
    setActive(index);
    setOpen(true);
  };
  const pick = (at: number) => {
    setOpen(false);
    if (at >= 0 && at < labels.length) onPick(at);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey) return;
    const { key } = event;
    const last = labels.length - 1;
    let next: number | null = null;
    if (key === 'ArrowDown') next = Math.min(last, active + 1);
    else if (key === 'ArrowUp') next = Math.max(0, active - 1);
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = last;
    else if (key === 'PageDown') next = Math.min(last, active + PAGE);
    else if (key === 'PageUp') next = Math.max(0, active - PAGE);

    const now = event.timeStamp;
    const searching = typed.current.text !== '' && now - typed.current.at < TYPING_PAUSE;
    if (next !== null) {
      if (open && !event.altKey) setActive(next);
      else if (!open && key.startsWith('Arrow')) show();
      else if (!open) return;
      else pick(active);
    } else if (key === 'Enter' || (key === ' ' && !searching)) {
      if (open) pick(active);
      else show();
    } else if (key === 'Tab') {
      // Moving on takes the choice along, as it does in the browser's own lists.
      if (open) pick(active);
      return;
    } else if (key.length === 1 && !event.altKey) {
      const text = (searching ? typed.current.text : '') + key.toLowerCase();
      typed.current = { text, at: now };
      const from = open ? active : index;
      // One letter goes on to the next match. More letters narrow down the one in view.
      const found = find(text, Math.max(0, text.length === 1 ? from + 1 : from) % Math.max(1, labels.length));
      if (!open) setOpen(true);
      setActive(found === -1 ? from : found);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <>
      <button
        ref={setButton}
        type="button"
        role="combobox"
        className={cx('gf-select', className)}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onMouseDown={keepFocus}
        onClick={() => {
          button?.focus({ preventScroll: true });
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={onKeyDown}
      >
        <span className="gf-select-value">{labels[index] ?? ''}</span>
        <ChevronDownIcon />
      </button>
      {open && button && (
        <Popover
          nested
          anchor={button}
          label={label}
          role="listbox"
          id={id}
          focus={false}
          className="gf-options-popover"
          onClose={(reason) => {
            setOpen(false);
            if (reason === 'escape') onEscape?.();
          }}
        >
          <div ref={listRef} role="presentation" className="gf-options" onMouseDown={keepFocus}>
            {labels.map((text, i) => (
              <div
                key={i}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === index}
                className={cx('gf-option', i === active && 'gf-option-active')}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => pick(i)}
              >
                <span className="gf-option-label">{text}</span>
                {i === index && <CheckIcon />}
              </div>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Calendar                                                            */
/* ------------------------------------------------------------------ */

function dateFormat(language: string, options: Intl.DateTimeFormatOptions): (key: string) => string {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' });
  } catch {
    // Not a language tag.
    format = new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' });
  }
  return (key) => format.format(new Date(`${key}T00:00:00Z`));
}

const CLOSER: Record<CalendarView, CalendarView | null> = { days: null, months: 'days', years: 'months' };
const FURTHER: Record<CalendarView, CalendarView | null> = { days: 'months', months: 'years', years: null };

/** A month to pick a day from. Its title leads to the months of the year, and from there to the years. */
function Calendar({ value, onPick }: { value: string; onPick: (value: string) => void }) {
  const { store, rtl } = useGrid();
  const text = store.getLocaleText();
  const root = useRef<HTMLDivElement>(null);
  const followFocus = useRef(false);
  const [today] = useState(() => toDateKey(new Date())!);
  const [view, setView] = useState<CalendarView>('days');
  const [at, setAt] = useState(value || today);
  const [seen, setSeen] = useState(value);
  // A date typed in the box shows up here.
  if (value !== seen) {
    setSeen(value);
    if (value) setAt(value);
  }

  useIsomorphicLayoutEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    root.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  });

  const firstDay = Number(text.calendarFirstDay) || 0;
  const language = text.calendarLanguage;
  const rows = calendarRows(view, at, firstDay);
  const title =
    view === 'days'
      ? dateFormat(language, { month: 'long', year: 'numeric' })(at)
      : view === 'months'
        ? at.slice(0, 4)
        : `${rows[0]![0]!.date.slice(0, 4)} – ${rows[rows.length - 1]!.at(-1)!.date.slice(0, 4)}`;
  const cellText = view === 'months' ? dateFormat(language, { month: 'short' }) : null;
  const dayName = dateFormat(language, { dateStyle: 'full' });
  const monthName = dateFormat(language, { month: 'long', year: 'numeric' });
  const weekday = dateFormat(language, { weekday: 'short' });
  const further = FURTHER[view];

  const change = (next: CalendarView) => {
    // The focused button is about to go. The panel holds the focus until its successor is drawn.
    root.current?.closest<HTMLElement>('.gf-popover')?.focus({ preventScroll: true });
    followFocus.current = true;
    setView(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      // The calendar is drawn at the end of the page, so Tab goes round inside it.
      const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled, [tabindex="-1"])'));
      const current = stops.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (current <= 0 ? stops.length - 1 : current - 1) : (current + 1) % stops.length;
      stops[next]?.focus();
      event.preventDefault();
      return;
    }
    if (!(event.target as HTMLElement).closest('.gf-calendar-grid')) return;
    const next = moveInCalendar(view, at, event.key, { shift: event.shiftKey, firstDay, rtl });
    if (next === null) return;
    event.preventDefault();
    followFocus.current = true;
    setAt(next);
  };

  return (
    <div ref={root} className="gf-calendar" onKeyDown={onKeyDown} onMouseDown={keepFocus}>
      <div className="gf-calendar-head">
        <button
          type="button"
          className="gf-calendar-title"
          disabled={!further}
          onClick={() => further && change(further)}
        >
          <span aria-live="polite">{title}</span>
          {further && <ChevronDownIcon />}
        </button>
        <button
          type="button"
          className="gf-icon-button"
          aria-label={text.previous}
          onClick={() => setAt(moveInCalendar(view, at, 'PageUp')!)}
        >
          <BackIcon />
        </button>
        <button
          type="button"
          className="gf-icon-button"
          aria-label={text.next}
          onClick={() => setAt(moveInCalendar(view, at, 'PageDown')!)}
        >
          <ForwardIcon />
        </button>
      </div>
      <div role="grid" aria-label={title} className={cx('gf-calendar-grid', `gf-calendar-${view}`)}>
        {view === 'days' && (
          <div role="row" className="gf-calendar-row">
            {rows[0]!.map((cell) => (
              <span key={cell.date} role="columnheader" className="gf-calendar-weekday">
                {weekday(cell.date)}
              </span>
            ))}
          </div>
        )}
        {rows.map((cells, r) => (
          <div key={r} role="row" className="gf-calendar-row">
            {cells.map((cell, c) => {
              const current = isSameCalendarCell(view, cell.date, at);
              const isToday = isSameCalendarCell(view, cell.date, today);
              return (
                <button
                  key={c}
                  type="button"
                  role="gridcell"
                  tabIndex={current ? 0 : -1}
                  data-autofocus={current ? '' : undefined}
                  aria-label={view === 'days' ? dayName(cell.date) : view === 'months' ? monthName(cell.date) : undefined}
                  aria-selected={value !== '' && isSameCalendarCell(view, cell.date, value)}
                  aria-current={isToday ? 'date' : undefined}
                  className={cx('gf-calendar-cell', cell.outside && 'gf-calendar-outside')}
                  onClick={() => {
                    const closer = CLOSER[view];
                    if (!closer) {
                      onPick(cell.date);
                      return;
                    }
                    setAt(cell.date);
                    change(closer);
                  }}
                >
                  {cellText
                    ? cellText(cell.date)
                    : view === 'days'
                      ? Number(cell.date.slice(8))
                      : Number(cell.date.slice(0, 4))}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="gf-calendar-foot">
        <button type="button" className="gf-link-button" onClick={() => onPick(today)}>
          {text.today}
        </button>
        {value !== '' && (
          <button type="button" className="gf-link-button" onClick={() => onPick('')}>
            {text.clearDate}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* A box for a date                                                    */
/* ------------------------------------------------------------------ */

interface DateFieldProps {
  /** The date as `2024-03-05`, or an empty text. */
  value: string;
  /** Called with every date that is complete, and with an empty text. Never with half a date. */
  onChange: (value: string, picked: boolean) => void;
  /** The name of the box. */
  label: string;
  className?: string;
  placeholder?: string;
  autoFocusInPanel?: boolean;
  /** Takes the focus and shows the calendar as soon as it is drawn. */
  openAtOnce?: boolean;
  /** Called when Escape closes the calendar. */
  onEscape?: () => void;
}

/** A box to type a date in, with a calendar to pick one from. */
export function DateField({
  value,
  onChange,
  label,
  className,
  placeholder,
  autoFocusInPanel,
  openAtOnce = false,
  onEscape,
}: DateFieldProps) {
  const text = useGrid().store.getLocaleText();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [field, setField] = useState<HTMLDivElement | null>(null);
  // What is being typed. When nothing is, the box shows the value.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState<false | 'focused' | 'aside'>(openAtOnce ? 'aside' : false);

  useEffect(() => {
    if (!openAtOnce) return;
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }, [openAtOnce]);

  const enterCalendar = () => {
    if (open) document.getElementById(id)?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    else setOpen('focused');
  };

  return (
    <div ref={setField} className={cx('gf-date-field', className)}>
      <input
        ref={input}
        type="text"
        dir="ltr"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        data-autofocus={autoFocusInPanel ? '' : undefined}
        aria-label={label}
        aria-invalid={typed !== null && typed.trim() !== '' && parseDateKey(typed) === null ? true : undefined}
        placeholder={placeholder}
        value={typed ?? value}
        onChange={(event) => {
          const next = event.target.value;
          setTyped(next);
          const date = next.trim() === '' ? '' : parseDateKey(next);
          if (date !== null && date !== value) onChange(date, false);
        }}
        onBlur={() => setTyped(null)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return;
          event.preventDefault();
          event.stopPropagation();
          enterCalendar();
        }}
      />
      <button
        type="button"
        className="gf-date-button"
        tabIndex={-1}
        aria-label={formatText('{action}: {column}', { action: text.chooseDate, column: label })}
        aria-haspopup="dialog"
        aria-expanded={open !== false}
        onMouseDown={keepFocus}
        onClick={() => (open ? setOpen(false) : setOpen('focused'))}
      >
        <CalendarIcon />
      </button>
      {open && field && (
        <Popover
          nested
          anchor={field}
          label={text.chooseDate}
          id={id}
          focus={open === 'focused'}
          onClose={(reason) => {
            setOpen(false);
            if (reason === 'escape') onEscape?.();
          }}
        >
          <Calendar
            value={value}
            onPick={(next) => {
              setTyped(null);
              setOpen(false);
              input.current?.focus({ preventScroll: true });
              onChange(next, true);
            }}
          />
        </Popover>
      )}
    </div>
  );
}
