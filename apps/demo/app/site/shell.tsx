import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavLink, ThemeToggle } from './controls';
import { loadDoc } from './docs';
import { Drawer } from './drawer';
import { ArrowLeftIcon, ArrowRightIcon, ExternalIcon, Mark } from './icons';
import { FIRST_SLUG, GRID_VERSION, NAV, REPO_URL, groupOf, hrefFor, neighbours } from './nav';
import { Page } from './render';
import { Search } from './search';
import { Toc } from './toc';

/** The pages of the documentation, group by group. It is drawn in the sidebar and in the menu. */
function DocsNav() {
  return (
    <div className="docs-nav">
      {NAV.map((group) => (
        <section key={group.title} className="docs-nav-group">
          <h2>{group.title}</h2>
          <ul>
            {group.pages.map((page) => (
              <li key={page.slug}>
                <NavLink href={hrefFor(page.slug)}>{page.label}</NavLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SiteLinks() {
  return (
    <ul className="site-links">
      <li>
        <NavLink href={hrefFor(FIRST_SLUG)} section="/docs">
          Docs
        </NavLink>
      </li>
      <li>
        <NavLink href="/demo/" section="/demo">
          Demo
        </NavLink>
      </li>
      <li>
        <a href={REPO_URL}>
          GitHub <ExternalIcon />
        </a>
      </li>
    </ul>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <Drawer>
        <SiteLinks />
        <DocsNav />
      </Drawer>
      <Link href="/" className="wordmark">
        <Mark />
        GridFold
      </Link>
      {GRID_VERSION ? (
        <a className="version" href={`${REPO_URL}/blob/main/CHANGELOG.md`}>
          <span className="visually-hidden">Version </span>v{GRID_VERSION}
        </a>
      ) : null}
      <nav className="site-nav" aria-label="Site">
        <SiteLinks />
      </nav>
      <div className="site-tools">
        <Search />
        <ThemeToggle />
      </div>
    </header>
  );
}

function PageLink({ slug, direction }: { slug: string; direction: 'previous' | 'next' }) {
  return (
    <Link href={hrefFor(slug)} className={`page-link page-link-${direction}`} rel={direction === 'next' ? 'next' : 'prev'}>
      <span className="page-link-label">
        {direction === 'previous' ? <ArrowLeftIcon /> : null}
        {direction === 'previous' ? 'Previous' : 'Next'}
        {direction === 'next' ? <ArrowRightIcon /> : null}
      </span>
      <strong>{loadDoc(slug).title}</strong>
    </Link>
  );
}

/** One page of the documentation: the list of pages, the page itself, and its sections. */
export function DocPage({ slug }: { slug: string }) {
  const doc = loadDoc(slug);
  const { previous, next } = neighbours(slug);
  return (
    <div className="docs">
      <nav className="docs-side" aria-label="Documentation">
        <DocsNav />
      </nav>
      <main id="content" className="docs-main" tabIndex={-1}>
        <article className="prose">
          <header className="page-head">
            <p className="eyebrow">{groupOf(slug)?.title}</p>
            <h1>{doc.title}</h1>
            <p className="lead">{doc.description}</p>
          </header>
          <Page blocks={doc.blocks} />
        </article>
        <footer className="page-foot">
          <nav className="page-links" aria-label="Previous and next page">
            {previous ? <PageLink slug={previous} direction="previous" /> : <span />}
            {next ? <PageLink slug={next} direction="next" /> : null}
          </nav>
          <p className="page-edit">
            Found a mistake, or something unclear?{' '}
            <a href={`${REPO_URL}/edit/main/apps/demo/content/${slug}.md`}>Edit this page on GitHub</a>.
          </p>
        </footer>
      </main>
      <aside className="docs-toc">
        <Toc items={doc.toc} />
      </aside>
    </div>
  );
}

export function docMetadata(slug: string): Metadata {
  const doc = loadDoc(slug);
  return { title: doc.title, description: doc.description };
}

export function PlainPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="content" className="plain" tabIndex={-1}>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
