import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatWhole, makePeople } from '../demo/data';
import { FIRST_SLUG, hrefFor } from '../site/nav';

const money = (value: number) => `$${formatWhole(Math.round(value))}`;

const PEOPLE = makePeople(1000);
const GROUPS = [...new Set(PEOPLE.map((person) => person.department))]
  .map((name) => {
    const members = PEOPLE.filter((person) => person.department === name);
    return { name, count: members.length, average: members.reduce((sum, person) => sum + person.salary, 0) / members.length };
  })
  .sort((a, b) => b.average - a.average)
  .slice(0, 4);

/** A tile: the whole of it follows the link in its title. The picture in it is decoration. */
function Tile({ name, slug, title, text, children }: { name: string; slug: string; title: string; text: string; children: ReactNode }) {
  return (
    <li className={`tile tile-${name}`}>
      <h3>
        <Link href={hrefFor(slug)}>{title}</Link>
      </h3>
      <p>{text}</p>
      <div className="tile-art" aria-hidden="true">
        {children}
      </div>
    </li>
  );
}

function MiniRows({ from, to }: { from: number; to: number }) {
  return PEOPLE.slice(from, to).map((person, row) => (
    <div key={person.id} className="mini-row">
      <b>{person.name}</b>
      <span>{person.city}</span>
      <span className="mini-figure" data-marked={(row > 0 && row < 4) || undefined}>
        {money(person.salary)}
      </span>
    </div>
  ));
}

/** Two discounts typed in, and the ones the drag fills after them. */
const PRICES: [item: string, price: string, discount: string][] = [
  ['Notebook', '$4.20', '10%'],
  ['Desk lamp', '$38.00', '15%'],
  ['Backpack', '$64.00', '20%'],
  ['Water bottle', '$18.50', '25%'],
];

export function Tiles() {
  return (
    <ul className="tiles">
      <Tile name="group" slug="grouping" title="Group and total" text="Fold rows into groups by any column. Sums and averages follow.">
        <div className="mini">
          {GROUPS.map((group) => (
            <div key={group.name} className="mini-row">
              <i className="mini-open" />
              <b>{group.name}</b>
              <span className="mini-count">{group.count} people</span>
              <i className="mini-bar">
                <i style={{ width: `${((group.average - 40_000) / 50_000) * 100}%` }} />
              </i>
              <span className="mini-figure">{money(group.average)}</span>
            </div>
          ))}
        </div>
      </Tile>

      <Tile name="fill" slug="editing" title="Edit and fill" text="Type in a cell, then pull its corner. The pattern carries on.">
        <div className="mini">
          {PRICES.map(([item, price, discount], row) => (
            <div key={item} className="mini-row">
              <b>{item}</b>
              <span>{price}</span>
              <span className="mini-figure" data-filled={row > 1 || undefined}>
                {discount}
              </span>
            </div>
          ))}
          <i className="mini-range" />
        </div>
      </Tile>

      <Tile name="look" slug="theming" title="Light, dark, or your own" text="Every colour and size is one line of CSS.">
        <div className="mini mini-light">
          <MiniRows from={0} to={6} />
        </div>
        <div className="mini mini-dark">
          <MiniRows from={0} to={6} />
        </div>
      </Tile>

      <Tile
        name="code"
        slug={FIRST_SLUG}
        title="One component"
        text="Give it rows and columns. Switch on the rest when you need it."
      >
        <pre>
          {'<'}
          <span className="tk-tag">DataGrid</span>
          {'\n  '}
          <span className="tk-prop">rowData</span>
          {'={people}\n  '}
          <span className="tk-prop">columnDefs</span>
          {'={columns}\n  '}
          <span className="tk-prop">cellSelection</span>
          {'\n/>'}
        </pre>
        <div className="mini">
          <MiniRows from={2} to={7} />
        </div>
      </Tile>
    </ul>
  );
}
