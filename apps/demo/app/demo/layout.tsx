import type { ReactNode } from 'react';
import { NavLink } from '../site/controls';
import './demo.css';

const GRIDS = [
  { href: '/demo/', name: 'People' },
  { href: '/demo/budget/', name: 'Budget' },
  { href: '/demo/weather/', name: 'Weather' },
  { href: '/demo/recipes/', name: 'Recipes' },
  { href: '/demo/timetable/', name: 'Timetable' },
  { href: '/demo/library/', name: 'Library' },
  { href: '/demo/right-to-left/', name: 'Right to left' },
];

/** The demo: several grids that show different things, one page each, so each can be linked to. */
export default function DemoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="demo">
      <nav className="demo-grids" aria-label="Demo grids">
        <ul>
          {GRIDS.map((grid) => (
            <li key={grid.href}>
              <NavLink href={grid.href}>{grid.name}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}
