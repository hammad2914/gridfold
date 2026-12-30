import type { ReactNode } from 'react';

/** One grid of the demo: what it is and what to try, its controls, and the grid with the rest of the window. */
export function Stage({
  title,
  text,
  controls,
  children,
}: {
  title: string;
  text: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main id="content" className="work" tabIndex={-1}>
      <header className="work-head">
        <div className="work-words">
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
        {controls ? <div className="toolbar">{controls}</div> : null}
      </header>
      <div className="sheet">{children}</div>
    </main>
  );
}
