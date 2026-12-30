import type { Metadata } from 'next';
import Link from 'next/link';
import { FoldedSheet } from './home/folded-sheet';
import { HeroGrid } from './home/hero-grid';
import { Tiles } from './home/tiles';
import './home/home.css';
import { CopyButton } from './site/controls';
import { FIRST_SLUG, GRID_VERSION, NPM_URL, REPO_URL, hrefFor } from './site/nav';

export const metadata: Metadata = {
  title: { absolute: 'GridFold: a data grid for React and Next.js' },
  description:
    'An open-source data grid for React and Next.js that scrolls a million rows. Sort, filter, group, edit and copy like in a spreadsheet. Free under the MIT licence.',
};

const MORE: { slug: string; title: string; text: string }[] = [
  { slug: 'sorting-and-filtering', title: 'Sort and filter', text: 'By several columns, with filters for text, numbers, dates and lists.' },
  { slug: 'columns', title: 'Arrange columns', text: 'Resize, move, pin and hide them, or gather them under shared headers.' },
  { slug: 'selection', title: 'Copy and paste', text: 'Select cells to see their sum. Copy to a spreadsheet, and paste back.' },
  { slug: 'master-detail', title: 'Open a row', text: 'Show anything under it, even another grid.' },
  { slug: 'keyboard', title: 'No mouse needed', text: 'Every cell can be reached from the keyboard and read aloud.' },
  { slug: 'nextjs', title: 'At home in Next.js', text: 'The server draws the first rows, so they arrive with the page.' },
];

export default function Home() {
  return (
    <main id="content" className="home" tabIndex={-1}>
      <section className="hero">
        <h1>
          The data grid that <br />
          unfolds a million rows
        </h1>
        <p className="hero-lead">
          Sort, filter, group and edit like in a spreadsheet, inside your React app. Free and open source.
        </p>
        <div className="actions">
          <Link href={hrefFor(FIRST_SLUG)} className="button button-main">
            Get started
          </Link>
          <Link href="/demo/" className="button button-quiet">
            Try the demo
          </Link>
        </div>
        <FoldedSheet />
      </section>

      <section className="home-section" aria-labelledby="try-heading">
        <h2 id="try-heading">Now the real one. Go on, play with it.</h2>
        <HeroGrid />
      </section>

      <section className="home-section" aria-labelledby="features-heading">
        <h2 id="features-heading">Everything a great table needs, ready on day one</h2>
        <Tiles />
        <ul className="more">
          {MORE.map((page) => (
            <li key={page.slug}>
              <Link href={hrefFor(page.slug)}>{page.title}</Link>
              <p>{page.text}</p>
            </li>
          ))}
        </ul>
        <p className="moving">
          Moving over? <Link href={hrefFor('from-ag-grid')}>Coming from AG Grid</Link> lists what is the same and what is
          not.
        </p>
      </section>

      <section className="home-section" aria-labelledby="end-heading">
        <div className="home-end">
          <h2 id="end-heading">Free, open, and built with friends</h2>
          <p>
            {GRID_VERSION ? `This is version ${GRID_VERSION}, and it is still young. ` : ''}Tell us what feels wrong, or
            pick something that is not built yet and make it yours.
          </p>
          <figure className="install-line">
            <pre>
              <code>npm install @gridfold/react</code>
            </pre>
            <CopyButton />
          </figure>
          <div className="actions">
            <a href={REPO_URL} className="button button-main">
              See it on GitHub
            </a>
            <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} className="button button-quiet">
              How to help
            </a>
          </div>
        </div>
      </section>

      <footer className="home-foot">
        <p>Every person and project shown here is made up.</p>
        <ul>
          <li>
            <a href={NPM_URL}>npm</a>
          </li>
          <li>
            <a href={`${REPO_URL}/blob/main/CHANGELOG.md`}>Changes</a>
          </li>
          <li>
            <a href={`${REPO_URL}/blob/main/LICENSE`}>MIT licence</a>
          </li>
        </ul>
      </footer>
    </main>
  );
}
