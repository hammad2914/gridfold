import type { CSSProperties, ReactNode } from 'react';
import { DepartmentCell, ProgressCell } from '../demo/cells';
import { formatDay, formatWhole, makePeople, type Person } from '../demo/data';

const money = (value: number) => `$${formatWhole(Math.round(value))}`;

const PEOPLE = makePeople(11);
/** The salaries under the highlighter, which the note beside the sheet adds up. */
const FIRST_MARKED = 2;
const LAST_MARKED = 6;
const marked = PEOPLE.slice(FIRST_MARKED, LAST_MARKED + 1).map((person) => person.salary);
const sum = marked.reduce((total, salary) => total + salary, 0);

/** One column on each fold of the sheet. */
const FOLDS: { title: string; width: number; figures?: boolean; cell: (person: Person) => ReactNode }[] = [
  { title: 'Name', width: 14, cell: (person) => <b>{person.name}</b> },
  { title: 'Department', width: 13.8, cell: (person) => <DepartmentCell value={person.department} /> },
  { title: 'City', width: 11.4, cell: (person) => person.city },
  { title: 'Salary', width: 11.4, figures: true, cell: (person) => money(person.salary) },
  { title: 'Joined', width: 12, cell: (person) => formatDay(person.joined) },
  { title: 'Training', width: 13.8, cell: (person) => <ProgressCell value={person.trainingPct} /> },
];

/** Each fold hangs on the edge of the one before it, so one angle opens and closes the whole sheet. */
function Fold({ index }: { index: number }) {
  const fold = FOLDS[index];
  if (!fold) return null;
  return (
    <div className="fold" style={{ '--fold-width': `${fold.width}em` } as CSSProperties}>
      <div className="fold-cell fold-head" data-figures={fold.figures}>
        {fold.title}
      </div>
      {PEOPLE.map((person, row) => (
        <div
          key={person.id}
          className="fold-cell"
          data-figures={fold.figures}
          data-marked={(fold.figures && row >= FIRST_MARKED && row <= LAST_MARKED) || undefined}
        >
          {fold.cell(person)}
        </div>
      ))}
      <Fold index={index + 1} />
    </div>
  );
}

/**
 * The picture at the top of the front page: a table that opens like a map. It is a picture and not
 * a grid, so it is hidden from screen readers; the real grid is further down.
 */
export function FoldedSheet() {
  return (
    <div className="stage" aria-hidden="true">
      <div className="stage-view">
        <div className="folded">
          <Fold index={0} />
        </div>
      </div>
      <div className="slip slip-filter">
        <b>Department</b>
        {['Design', 'Engineering', 'Finance', 'Sales'].map((name, index) => (
          <span key={name} className="slip-choice" data-on={index < 2 || undefined}>
            {name}
          </span>
        ))}
      </div>
      <div className="slip slip-sum">
        <span>
          Average <b>{money(sum / marked.length)}</b>
        </span>
        <span>
          Sum <b>{money(sum)}</b>
        </span>
      </div>
    </div>
  );
}
