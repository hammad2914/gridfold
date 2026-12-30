'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** Settings that are not needed all the time, behind a button. A click elsewhere or Escape closes them. */
export function Options({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) box.current.open = false;
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, []);

  return (
    <details
      ref={box}
      className="options"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !box.current?.open) return;
        box.current.open = false;
        box.current.querySelector('summary')?.focus();
      }}
    >
      <summary className="action action-quiet">Options</summary>
      <div className="options-panel">{children}</div>
    </details>
  );
}
