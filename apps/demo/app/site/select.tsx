'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface Choice<T> {
  value: T;
  label: string;
}

/** A list to choose one thing from, in the look of the site. Focus stays on its button. */
export function Select<T extends string | number>({
  label,
  value,
  choices,
  onChange,
  labelInside = false,
}: {
  label: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  /** Shows the label in the button, before the choice. */
  labelInside?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const chosen = choices.findIndex((choice) => choice.value === value);
  const [active, setActive] = useState(chosen);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const show = () => {
    setActive(chosen);
    setOpen(true);
  };
  const pick = (index: number) => {
    setOpen(false);
    const choice = choices[index];
    if (choice && choice.value !== value) onChange(choice.value);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    const last = choices.length - 1;
    if (key === 'Tab') {
      if (open) pick(active);
      return;
    }
    if (key === 'Escape') {
      if (!open) return;
      setOpen(false);
    } else if (key === 'Enter' || key === ' ') {
      if (open) pick(active);
      else show();
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (!open) show();
      else setActive(Math.max(0, Math.min(last, active + (key === 'ArrowDown' ? 1 : -1))));
    } else if (open && (key === 'Home' || key === 'End')) {
      setActive(key === 'Home' ? 0 : last);
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // A letter goes to the next choice that starts with it.
      const from = open ? active : chosen;
      const order = choices.map((_, i) => (from + 1 + i) % choices.length);
      const found = order.find((i) => choices[i]!.label.toLowerCase().startsWith(key.toLowerCase()));
      if (!open) setOpen(true);
      setActive(found ?? from);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div ref={box} className="select" onBlur={(event) => !box.current?.contains(event.relatedTarget) && setOpen(false)}>
      <button
        type="button"
        role="combobox"
        className="select-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={onKeyDown}
      >
        {labelInside && <span className="select-label">{label}</span>}
        <span className="select-value">{choices[chosen]?.label}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6.25 8 10.25 12 6.25" />
        </svg>
      </button>
      {open && (
        <div
          ref={list}
          id={id}
          role="listbox"
          aria-label={label}
          className="select-list"
          onMouseDown={(event) => event.preventDefault()}
        >
          {choices.map((choice, i) => (
            <div
              key={choice.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === chosen}
              className={i === active ? 'select-option select-option-active' : 'select-option'}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => pick(i)}
            >
              {choice.label}
              {i === chosen && (
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m3.25 8.5 3.25 3.25 6.25-7" />
                </svg>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
