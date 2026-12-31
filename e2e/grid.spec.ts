import { readFile } from 'node:fs/promises';

import { expect, test, type Locator } from '@playwright/test';

import { DemoPage, toNumber } from './demo-page';

let demo: DemoPage;

/** The place in the grid of the row a cell is in. */
async function rowIndexOf(cell: Locator): Promise<number> {
  return Number(await cell.locator('xpath=ancestor::*[@data-row-index]').getAttribute('data-row-index'));
}

/** The rows in view, each with its place on the screen, and whether they leave a gap. */
const view = () =>
  demo.grid.evaluate((grid) => {
    // Between the header and the row of totals.
    const top = grid.querySelector('.gf-header')!.getBoundingClientRect().bottom;
    const bottom = grid.querySelector('.gf-pinned-rows-bottom')!.getBoundingClientRect().top;
    const rows = [...grid.querySelectorAll('[data-row-index]')]
      .map((row) => {
        const { top, height } = row.getBoundingClientRect();
        return { index: Number(row.getAttribute('data-row-index')), top, height };
      })
      .filter((row) => row.top + row.height > top + 1 && row.top < bottom - 1)
      .sort((a, b) => a.top - b.top);
    // Right after a leap the browser may not have drawn the new rows yet.
    if (rows.length === 0) return { first: -1, last: -1, top: 0, full: false };
    const last = rows.at(-1)!;
    const gap = rows.some((row, i) => i > 0 && row.index !== rows[i - 1]!.index + 1);
    return { first: rows[0]!.index, last: last.index, top: rows[0]!.top, full: !gap && rows[0]!.top <= top + 1 && last.top + last.height >= bottom - 2 };
  });

/** Scrolls to a part of the way down, as dragging the scrollbar does, and waits for the rows. */
async function leapTo(part: number): Promise<void> {
  await demo.grid.evaluate((grid, p) => (grid.scrollTop = (grid.scrollHeight - grid.clientHeight) * p), part);
  await expect.poll(async () => (await view()).full).toBe(true);
}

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
  await expect(demo.grid).toHaveAttribute('aria-rowcount', '100002');
  expect(await demo.grid.locator('[data-row-index]').count()).toBeLessThan(80);

  await demo.cell(0, 'name').click();
  await page.keyboard.press('Control+End');
  await expect(demo.row(99_999)).toBeVisible();
  expect(await demo.grid.locator('[data-row-index]').count()).toBeLessThan(80);
  expect(problems).toEqual([]);
});

test('reaches every one of 1,000,000 rows', async ({ page }) => {
  test.slow();
  await demo.open(1_000_000);
  await demo.cell(0, 'name').click();
  await page.keyboard.press('Control+End');
  await expect.poll(view).toMatchObject({ last: 999_999, full: true });
  await expect(demo.cell(999_999, 'fullTime')).toBeFocused();
  await page.keyboard.press('Control+Home');
  await expect.poll(view).toMatchObject({ first: 0, full: true });

  // Dragging the scrollbar half way shows the middle of the rows.
  await demo.grid.evaluate((grid) => (grid.scrollTop = (grid.scrollHeight - grid.clientHeight) / 2));
  await expect.poll(async () => Math.abs((await view()).first - 500_000)).toBeLessThan(100);
  expect((await view()).full).toBe(true);

  // From there the wheel moves row by row, and nothing jumps once it rests.
  const before = await view();
  const box = (await demo.grid.boundingBox())!;
  await page.mouse.move(box.x + 600, box.y + 400);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 360);
  // Firefox places the rows to a fraction of a pixel.
  const moved = { ...before, first: before.first + 50, last: before.last + 50, top: expect.closeTo(before.top, 0) };
  await expect.poll(view).toEqual(moved);
  await page.waitForTimeout(400);
  expect(await view()).toEqual(moved);

  // Far fewer rows still fill the view.
  await page.getByRole('combobox', { name: 'Rows', exact: true }).click();
  await page.getByRole('option', { name: '1,000', exact: true }).click();
  await expect(demo.status).toContainText('1,000');
  await expect.poll(async () => (await view()).full).toBe(true);
});

test('keeps its place among 1,000,000 rows when it is hidden, busy or being edited', async ({ page }) => {
  test.slow();
  await demo.open(1_000_000);
  await leapTo(0.3);
  await page.waitForTimeout(300);
  const before = await view();
  expect(before.first).toBeGreaterThan(100_000);

  // Hidden, as in a tab that is not the open one, and shown again.
  const show = (display: string) =>
    // By class: a hidden grid has no role.
    page.locator('.gf-grid').evaluate(async (root, value) => {
      root.parentElement!.style.display = value;
      await new Promise((done) => setTimeout(done, 300));
    }, display);
  await show('none');
  await show('');
  await expect.poll(view).toEqual({ ...before, top: expect.closeTo(before.top, 0) });

  // A lot of wheel movement while the page is too busy to hear of it.
  const box = (await demo.grid.boundingBox())!;
  await page.mouse.move(box.x + 600, box.y + 300);
  const busy = demo.grid.evaluate(() => {
    const until = performance.now() + 400;
    while (performance.now() < until);
  });
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 720);
  await busy;
  const after = { ...before, first: before.first + 200, last: before.last + 200, top: expect.closeTo(before.top, 0) };
  await expect.poll(view).toEqual(after);

  // Some browsers glide after a turn of the wheel. The grid must not move the scrollbar before the end.
  await page.waitForTimeout(400);
  const glide = await demo.grid.evaluate(async (grid) => {
    const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
    // Safari scrolls for an event made by a script as well, which would add to the glide made here.
    grid.addEventListener('wheel', (event) => event.preventDefault(), { once: true, passive: false });
    grid.dispatchEvent(new WheelEvent('wheel', { deltaY: 720, bubbles: true, cancelable: true }));
    const from = grid.scrollTop;
    grid.scrollTop += 360;
    await pause(400);
    const halfway = grid.scrollTop - from;
    grid.scrollTop += 360;
    await pause(400);
    return { halfway, end: grid.scrollTop - from };
  });
  expect(glide.halfway).toBeCloseTo(360, 0);
  // Now it has, and the scrollbar is where it belongs: less far down than the rows went.
  expect(glide.end).toBeLessThan(360);
  await expect.poll(view).toEqual({ ...after, first: after.first + 20, last: after.last + 20 });

  // A menu opened right after scrolling stays open.
  await page.mouse.wheel(0, 360);
  const row = before.first + 235;
  await demo.cell(row, 'salary').click({ button: 'right' });
  await page.waitForTimeout(400);
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');

  // Typing in an editor that was scrolled out of view goes back to its row.
  await demo.cell(row, 'salary').dblclick();
  await expect(demo.cell(row, 'salary').getByRole('textbox')).toBeFocused();
  await leapTo(0.7);
  expect((await view()).first).toBeGreaterThan(500_000);
  await page.keyboard.type('77');
  await expect.poll(async () => Math.abs((await view()).first - row)).toBeLessThan(30);
  await page.keyboard.press('Escape');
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

test('sets an exact column width from the keyboard', async ({ page }) => {
  await demo.open();
  const width = async () => Math.round((await demo.header('Department').boundingBox())!.width);
  const openWidthBox = async () => {
    const item = (await demo.openMenu('Department')).getByRole('menuitem', { name: 'Set width' });
    await item.focus();
    await page.keyboard.press('Enter');
    const box = page.getByRole('spinbutton', { name: 'Width in pixels' });
    await expect(box).toBeFocused();
    return box;
  };

  await expect(await openWidthBox()).toHaveValue(String(await width()));
  // What is there is selected, so typing replaces it.
  await page.keyboard.type('275');
  await page.keyboard.press('Enter');
  await expect.poll(width).toBe(275);
  await expect(demo.headerLabel('Department')).toBeFocused();

  // An empty box has nothing to apply, and going back returns to the menu item.
  await (await openWidthBox()).fill('');
  await expect(page.getByRole('button', { name: 'Apply' })).toBeDisabled();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('menuitem', { name: 'Set width' })).toBeFocused();
  expect(await width()).toBe(275);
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

  await page.getByRole('combobox', { name: 'Group by' }).click();
  await page.getByRole('option', { name: 'Department', exact: true }).click();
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

test('fills cells by dragging the corner, and undoes it in one step', async ({ page }) => {
  await demo.open();
  const before = await demo.shownNumbers('salary');
  await demo.cell(1, 'salary').click();
  await demo.drag(demo.fillHandle, demo.cell(5, 'salary'));
  await expect(demo.cell(5, 'salary')).toHaveClass(/gf-cell-fill/);
  await page.mouse.up();

  const filled = before.map((value, row) => (row >= 1 && row <= 5 ? before[1]! : value));
  expect(await demo.shownNumbers('salary')).toEqual(filled);
  await expect(demo.cell(1, 'salary')).toBeFocused();
  await page.keyboard.press('Control+z');
  expect(await demo.shownNumbers('salary')).toEqual(before);
});

test('gives up a fill on Escape, and fills down from the keyboard', async ({ page }) => {
  await demo.open();
  const before = await demo.shownNumbers('salary');
  await demo.cell(0, 'salary').click();
  await demo.drag(demo.fillHandle, demo.cell(3, 'salary'));
  await page.keyboard.press('Escape');
  await expect(demo.cell(3, 'salary')).not.toHaveClass(/gf-cell-fill/);
  await page.mouse.up();
  expect(await demo.shownNumbers('salary')).toEqual(before);

  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+d');
  expect((await demo.shownNumbers('salary')).slice(0, 5)).toEqual([before[0], before[0], before[0], before[0], before[4]]);
});

test('keeps filling while it scrolls past the bottom edge', async ({ page }) => {
  await demo.open();
  await demo.cell(0, 'salary').click();
  const box = (await demo.grid.boundingBox())!;
  const cell = (await demo.cell(0, 'salary').boundingBox())!;
  await demo.drag(demo.fillHandle, demo.cell(3, 'salary'));
  await page.mouse.move(cell.x + 20, box.y + box.height + 10, { steps: 4 });
  const filling = demo.grid.locator('.gf-cell-fill');
  // Row 0 stays drawn, so what is far below it was scrolled to.
  await expect.poll(async () => rowIndexOf(filling.last())).toBeGreaterThan(40);
  await page.mouse.up();

  // The handle is now on the last cell filled.
  const last = demo.fillHandle.locator('xpath=..');
  await expect(last).toHaveText((await demo.cell(0, 'salary').textContent())!);
  expect(await rowIndexOf(last)).toBeGreaterThan(40);
});

const scrolled = () => demo.grid.evaluate((el) => [el.scrollLeft, el.scrollTop]);

test('fills sideways from a cell at the bottom edge, without scrolling down', async ({ page }) => {
  await demo.open();
  await demo.cell(0, 'salary').click();
  do await page.keyboard.press('ArrowDown');
  while ((await scrolled())[1] === 0);
  const before = await scrolled();
  const row = await rowIndexOf(demo.fillHandle);
  await demo.drag(demo.fillHandle, demo.cell(row, 'bonusPct'));
  await page.waitForTimeout(300);
  expect(await scrolled()).toEqual(before);
  await expect(demo.cell(row, 'bonusPct')).toHaveClass(/gf-cell-fill/);
  await page.keyboard.press('Escape');
  await page.mouse.up();
});

test('fills straight down from a cell at the right edge, without scrolling sideways', async ({ page }) => {
  await demo.open();
  // Walking right brings a column in flush with the right edge.
  await demo.cell(1, 'salary').click();
  do await page.keyboard.press('ArrowRight');
  while ((await scrolled())[0] === 0 || (await demo.fillHandle.count()) === 0);
  const colId = (await demo.fillHandle.locator('xpath=..').getAttribute('data-col-id'))!;
  const before = await scrolled();
  const value = (await demo.cell(1, colId).textContent())!;
  const box = (await demo.fillHandle.boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 11, box.y + 90, { steps: 6 });
  await page.waitForTimeout(300);
  expect(await scrolled()).toEqual(before);
  await expect(demo.cell(3, colId)).toHaveClass(/gf-cell-fill/);
  await page.mouse.up();
  await expect(demo.cell(3, colId)).toHaveText(value);
});

test('opens the editor on a double click in the corner of a cell', async () => {
  await demo.open();
  const salary = demo.cell(2, 'salary');
  const box = (await salary.boundingBox())!;
  await salary.dblclick({ position: { x: box.width - 6, y: box.height - 6 } });
  await expect(salary.getByRole('textbox')).toBeFocused();
});

test('selects down a pinned column without taking the one beside it', async ({ page }) => {
  await demo.open();
  await demo.grid.evaluate((el) => (el.scrollLeft = 300));
  await demo.drag(demo.cell(0, 'name'), demo.cell(3, 'name'));
  // Long enough for the scrolling at the edges to have had its say.
  await page.waitForTimeout(200);
  await expect(demo.cell(3, 'name')).toHaveClass(/gf-cell-range/);
  await expect(demo.grid.locator('.gf-center .gf-cell-range')).toHaveCount(0);
  expect((await scrolled())[0]).toBe(300);
  await page.mouse.up();
});

test('carries on a series, and copies it instead while Ctrl is held', async ({ page }) => {
  await demo.open();
  const bonus = async () => (await demo.shown('bonusPct')).slice(0, 5);
  for (const [row, value] of ['1', '2'].entries()) {
    await demo.cell(row, 'bonusPct').click();
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
  }
  await demo.drag(demo.cell(0, 'bonusPct'), demo.cell(1, 'bonusPct'));
  await page.mouse.up();
  await demo.drag(demo.fillHandle, demo.cell(4, 'bonusPct'));
  await page.mouse.up();
  expect(await bonus()).toEqual(['1%', '2%', '3%', '4%', '5%']);

  await page.keyboard.press('Control+z');
  await demo.drag(demo.cell(0, 'bonusPct'), demo.cell(1, 'bonusPct'));
  await page.mouse.up();
  await demo.drag(demo.fillHandle, demo.cell(4, 'bonusPct'));
  await page.keyboard.down('Control');
  await page.mouse.up();
  await page.keyboard.up('Control');
  expect(await bonus()).toEqual(['1%', '2%', '1%', '2%', '1%']);
});

test('fills up, right and left from the keyboard', async ({ page }) => {
  await demo.open();
  const before = await demo.shownNumbers('salary');
  await demo.cell(2, 'salary').click();
  for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Control+Shift+d');
  expect((await demo.shownNumbers('salary')).slice(0, 4)).toEqual([before[2], before[2], before[2], before[3]]);

  await demo.cell(0, 'bonusPct').click();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Control+Shift+r');
  await expect(demo.cell(0, 'salary')).toHaveText((await demo.cell(0, 'bonusPct').textContent())!.replace('%', ''));
  await page.keyboard.press('Control+z');
  await demo.cell(0, 'salary').click();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+r');
  expect(toNumber((await demo.cell(0, 'bonusPct').textContent())!.replace('%', ''))).toBe(before[2]);
});

test('keeps pinned rows and the total in place while the others scroll', async ({ page }) => {
  await demo.open();
  const names = (await demo.shown('name')).slice(0, 3);
  await demo.openOptions();
  await page.getByLabel('Keep the first two people in place').check();
  const top = demo.grid.locator('.gf-pinned-rows-top [role="row"]');
  await expect(top).toHaveCount(2);
  await expect(top.first()).toContainText(names[0]!);
  await expect(demo.cell(0, 'name')).toHaveText(names[2]!);

  const total = demo.grid.getByRole('row').filter({ hasText: 'Total' }).last();
  const places = async () => [(await top.first().boundingBox())!.y, (await total.boundingBox())!.y];
  const before = await places();
  const salaries = await total.locator('[data-col-id="totalPay"]').textContent();
  await demo.cell(0, 'salary').click();
  await page.keyboard.press('Control+End');
  await expect(demo.row(997)).toBeVisible();
  // Browsers round a scrolled position to a fraction of a pixel.
  for (const [i, y] of (await places()).entries()) expect(Math.abs(y - before[i]!)).toBeLessThan(1);
  // The last row stops above the total, not under it.
  const last = (await demo.row(997).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(before[1]! + 1);

  await page.getByLabel('Search every column').fill('berlin');
  await expect(total.locator('[data-col-id="totalPay"]')).not.toHaveText(salaries!);
});

test('opens a menu on a cell, with the mouse and from the keyboard', async ({ page, context, browserName }) => {
  await demo.open();
  const menu = page.getByRole('menu', { name: 'Cell menu' });
  await demo.cell(1, 'department').click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Copy' })).toBeFocused();
  // Department cannot be edited, so there is nothing to paste into.
  await expect(menu.getByRole('menuitem', { name: 'Paste' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(demo.cell(1, 'department')).toBeFocused();

  await demo.cell(1, 'department').click({ button: 'right' });
  const waiting = page.waitForEvent('download');
  await menu.getByRole('menuitem', { name: 'Download as CSV' }).click();
  await waiting;
  await expect(menu).toBeHidden();

  // Only Chromium lets a test use the clipboard.
  if (browserName !== 'chromium') return;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const salaries = await demo.shownNumbers('salary');
  await demo.drag(demo.cell(0, 'salary'), demo.cell(1, 'salary'));
  await page.mouse.up();
  await demo.cell(1, 'salary').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Copy' }).click();
  await demo.cell(4, 'salary').click();
  await page.keyboard.press('Shift+F10');
  await menu.getByRole('menuitem', { name: 'Paste' }).click();
  await expect(menu).toBeHidden();
  expect((await demo.shownNumbers('salary')).slice(4, 6)).toEqual(salaries.slice(0, 2));
});

test('draws only part of a long list of filter values, and reaches the rest', async ({ page }) => {
  await demo.open();
  await demo.grid.getByRole('button', { name: 'Filter: Joined' }).last().click();
  const list = page.getByRole('group', { name: 'Joined' });
  const boxes = list.getByRole('checkbox');
  await expect(boxes.first()).toBeVisible();
  expect(await boxes.count()).toBeLessThan(40);
  const firstValue = (await list.locator('label').first().textContent())!;

  await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(list.getByText(/2026/).last()).toBeVisible();
  expect(await boxes.count()).toBeLessThan(40);

  // Tab goes on past what was drawn at first.
  // The list draws the top again a moment after the scroll: wait for it, or the first box is still one from the end.
  await list.evaluate((el) => el.scrollTo(0, 0));
  await expect(list.locator('label').first()).toHaveText(firstValue);
  await boxes.first().focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('Tab');
  await expect(list.locator(':focus')).toBeVisible();
  expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(300);
  await page.keyboard.press('Space');
  await expect(demo.status).toContainText('Filtered');
  await expect(list.locator(':focus')).not.toBeChecked();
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
  await demo.openOptions();
  await page.getByLabel('Split the rows into pages').check();
  const pages = page.getByRole('navigation', { name: 'Pages' });
  await expect(pages).toContainText('of 1,000');

  const before = await demo.cell(0, 'name').textContent();
  await pages.getByRole('button', { name: 'Next page' }).click();
  await expect(pages.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  expect(await demo.shown('name')).not.toContain(before);
});

test('follows the system theme until told otherwise, and again when asked to', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await demo.open();
  const background = () => demo.grid.evaluate((grid) => getComputedStyle(grid.closest('.gf-grid')!).backgroundColor);
  const dark = await background();

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect.poll(background).not.toBe(dark);
  const light = await background();

  // Choosing what the system says is the same as following it again.
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect.poll(background).toBe(dark);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(background).toBe(light);
});
