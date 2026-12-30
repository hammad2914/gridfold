import type { Person, Status } from './data';
import './cells.css';

const STATUS_CLASS: Record<Status, string> = {
  Active: 'status-active',
  'New starter': 'status-new',
  'On leave': 'status-leave',
  Leaving: 'status-leaving',
  Left: 'status-left',
};

export function StatusCell({ value }: { value: Status }) {
  return <span className={`status ${STATUS_CLASS[value] ?? ''}`}>{value}</span>;
}

/** The department in a colour of its own, so people of one department are found at a glance. */
export function DepartmentCell({ value }: { value: Person['department'] }) {
  return value ? <span className={`tag tag-${value.toLowerCase().replace(/\W+/g, '-')}`}>{value}</span> : null;
}

export function ProgressCell({ value }: { value: number }) {
  const percent = typeof value === 'number' ? value : 0;
  return (
    <span className="progress">
      <span className="progress-track" aria-hidden="true">
        <span className="progress-fill" style={{ width: `${percent}%` }} />
      </span>
      <span className="progress-figure">{percent}%</span>
    </span>
  );
}
