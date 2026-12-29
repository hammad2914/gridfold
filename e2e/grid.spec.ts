import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { DemoPage, toNumber } from './demo-page';

let demo: DemoPage;

test.beforeEach(({ page }) => {
  demo = new DemoPage(page);
});

test('shows 100,000 rows while drawing only those on screen', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });

  await demo.open(100_000);
  await expect(demo.grid).toHaveAttribute('aria-rowcount', '100001');
  expect(await demo.grid.locator('[data-row-index]').count()).toBeLessThan(80);

  await demo.cell(0, 'name').click();
  await page.keyboard.press('Control+End');
  await expect(demo.row(99_999)).toBeVisible();
  expect(await demo.grid.locator('[data-row-index]').count()).toBeLessThan(80);
  expect(problems).toEqual([]);
});

test('sorts by a column when its header is clicked', async () => {
  await demo.open();

  await demo.headerLabel('Salary').click();
  await expect(demo.header('Salary')).toHaveAttribute('aria-sort', 'ascending');
  const up = await demo.shownNumbers('salary');
  expect(up.length).toBeGreaterThan(5);
  expect(up).toEqual([...up].sort((a, b) => a - b));

  await demo.headerLabel('Salary').click();
  await expect(demo.header('Salary')).toHaveAttribute('aria-sort', 'descending');
  const down = await demo.shownNumbers('salary');
  expect(down).toEqual([...down].sort((a, b) => b - a));
  expect(down[0]).toBeGreaterThan(up[0]!);
});

test('filters from the box under a header, and from the search box', async ({ page }) => {
  await demo.open();

  const box = demo.grid.getByRole('textbox', { name: 'Filter: Salary' });
  await box.fill('>90000');
  await expect(demo.status).toContainText('Filtered');
  const salaries = await demo.shownNumbers('salary');
  expect(salaries.length).toBeGreaterThan(0);
  expect(Math.min(...salaries)).toBeGreaterThan(90_000);

  await box.fill('');
  await expect(demo.status).not.toContainText('Filtered');

  await page.getByLabel('Search every column').fill('berlin');
  await expect(demo.status).toContainText('Filtered');
  expect(new Set(await demo.shown('city'))).toEqual(new Set(['Berlin']));
});

test('opens a column menu from the keyboard and gives the focus back', async ({ page }) => {
  await demo.open();

  const menu = await demo.openMenu('Department');
  await expect(menu.getByRole('menuitemradio', { name: 'Sort ascending' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(demo.headerLabel('Department')).toBeFocused();
});

test('pins a column to the right from its menu', async () => {
  await demo.open();

  const menu = await demo.openMenu('Department');
  await menu.getByRole('menuitemradio', { name: 'Pin right' }).click();
  await expect(demo.row(0).locator('.gf-pinned-right [data-col-id="department"]')).toBeVisible();
});

test('edits a cell, updates what is computed from it, and undoes it', async ({ page }) => {
  await demo.open();
  const salary = demo.cell(0, 'salary');
  const total = demo.cell(0, 'totalPay');
  const salaryBefore = (await salary.textContent())!;
  const totalBefore = (await total.textContent())!;
  const bonus = toNumber((await demo.cell(0, 'bonusPct').textContent())!.replace('%', ''));

  await salary.dblclick();
  const editor = salary.getByRole('textbox');
  await expect(editor).toBeFocused();
  await editor.fill('200000');
  await page.keyboard.press('Enter');
  await expect(salary).toHaveText('200,000');
  await expect(total).toHaveText(Math.round(200_000 * (1 + bonus / 100)).toLocaleString('en-US'));

  await page.keyboard.press('Control+z');
  await expect(salary).toHaveText(salaryBefore);
  await expect(total).toHaveText(totalBefore);
});

test('opens and closes a detail row from the keyboard', async ({ page }) => {
  await demo.open();
  const name = (await demo.cell(0, 'name').textContent())!;
  const projects = page.getByRole('grid', { name: `Projects for ${name}` });

  await demo.cell(0, 'name').click();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(projects).toBeVisible();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(projects).toBeHidden();
});

test('groups rows and opens a group', async ({ page }) => {
  await demo.open();

  await page.getByRole('combobox', { name: 'Group rows by' }).selectOption('department');
  const first = demo.row(0);
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(first).toContainText('Customer support');
  await first.getByRole('button', { name: 'Expand' }).first().click();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await expect(demo.row(1)).toHaveAttribute('aria-level', '2');
});

test('adds up a dragged range and copies it to the clipboard', async ({ page, context, browserName }) => {
  await demo.open();
  const from = (await demo.cell(0, 'salary').boundingBox())!;
  const to = (await demo.cell(2, 'salary').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();

  const values = (await demo.shownNumbers('salary')).slice(0, 3);
  const sum = values.reduce((total, value) => total + value, 0);
  await expect(demo.status).toContainText(`Sum${sum.toLocaleString('en-US')}`);

  // Only Chromium lets a test read the clipboard.
  if (browserName !== 'chromium') return;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.keyboard.press('Control+c');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.trim().split(/\r?\n/).map(toNumber)).toEqual(values);
});

test('downloads what is shown as CSV', async ({ page }) => {
  await demo.open();
  const name = (await demo.cell(0, 'name').textContent())!;

  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('people.csv');
  const lines = (await readFile(await download.path(), 'utf8')).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  expect(lines).toHaveLength(1_001);
  expect(lines[0]).toMatch(/^Name,Department,Job title,/);
  expect(lines[1]).toContain(name);
});

test('splits the rows into pages', async ({ page }) => {
  await demo.open();
  await page.getByLabel('Split the rows into pages').check();
  const pages = page.getByRole('navigation', { name: 'Pages' });
  await expect(pages).toContainText('of 1,000');

  const before = await demo.cell(0, 'name').textContent();
  await pages.getByRole('button', { name: 'Next page' }).click();
  await expect(pages.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  expect(await demo.shown('name')).not.toContain(before);
});

test('follows the system theme when asked to', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await demo.open();
  const background = () => demo.grid.evaluate((grid) => getComputedStyle(grid.closest('.gf-grid')!).backgroundColor);
  const light = await background();

  await page.getByRole('radio', { name: 'System' }).check();
  await expect.poll(background).not.toBe(light);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(background).toBe(light);
});
