import { expect, test, type Locator, type Page } from '@playwright/test';

/* The demo in Urdu: the same grid, with everything on the other side. */

const gridOf = (page: Page) => page.getByRole('grid', { name: 'Right to left' });
const cellOf = (page: Page, row: number, colId: string) =>
  gridOf(page).locator(`[data-row-index="${row}"] [data-col-id="${colId}"]`).first();
const headerOf = (page: Page, colId: string) => gridOf(page).locator(`.gf-header-leaf[data-col-id="${colId}"]`);

async function boxOf(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { ...box, right: box.x + box.width, middle: box.x + box.width / 2, centre: box.y + box.height / 2 };
}

// Narrow enough for the columns not to fit, so that there is something to scroll.
test.use({ viewport: { width: 1100, height: 760 } });

test.beforeEach(async ({ page }) => {
  await page.goto('/demo/right-to-left/');
  await expect(cellOf(page, 0, 'from')).toBeVisible();
});

test('columns start from the right and scroll to the left', async ({ page }) => {
  const grid = gridOf(page);
  const edge = await grid.evaluate((el) => el.getBoundingClientRect().left + el.clientLeft + el.clientWidth);
  const bus = await boxOf(cellOf(page, 0, 'id'));
  expect((await boxOf(cellOf(page, 0, 'from'))).right).toBeCloseTo(bus.x, 0);
  expect(edge - bus.right).toBeCloseTo(44, 0);

  await grid.evaluate((el) => (el.scrollLeft = -el.scrollWidth));
  const meal = cellOf(page, 0, 'meal');
  await expect(meal).toBeInViewport();
  const left = await grid.evaluate((el) => el.getBoundingClientRect().left + el.clientLeft);
  expect((await boxOf(meal)).x).toBeCloseTo(left, 0);
  expect((await boxOf(headerOf(page, 'meal'))).x).toBeCloseTo(left, 0);
  // The pinned column has not moved.
  expect((await boxOf(cellOf(page, 0, 'id'))).x).toBeCloseTo(bus.x, 0);
});

test('the arrow keys go the way they point, and bring columns into view', async ({ page }) => {
  await cellOf(page, 0, 'to').click();
  await page.keyboard.press('ArrowLeft');
  await expect(cellOf(page, 0, 'date')).toBeFocused();
  await page.keyboard.press('End');
  await expect(cellOf(page, 0, 'meal')).toBeFocused();
  await expect(cellOf(page, 0, 'meal')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowRight');
  await expect(cellOf(page, 0, 'seats')).toBeFocused();

  await gridOf(page).evaluate((el) => (el.scrollLeft = 0));
  await headerOf(page, 'from').locator('.gf-header-label').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(headerOf(page, 'to').locator('.gf-header-label')).toBeFocused();
});

test('a column grows towards the left, and can be dragged to another place', async ({ page }) => {
  const before = await boxOf(headerOf(page, 'from'));
  const handle = await boxOf(headerOf(page, 'from').locator('.gf-resize-handle'));
  // Inside the line between the columns.
  expect(Math.abs(handle.x - before.x)).toBeLessThan(2);
  await page.mouse.move(handle.middle, handle.centre);
  await page.mouse.down();
  await page.mouse.move(handle.middle - 50, handle.centre, { steps: 4 });
  await page.mouse.up();
  const after = await boxOf(headerOf(page, 'from'));
  expect(after.width).toBeCloseTo(before.width + 50, 0);
  expect(after.right).toBeCloseTo(before.right, 0);

  const to = await boxOf(headerOf(page, 'to'));
  const departs = await boxOf(headerOf(page, 'departs'));
  await page.mouse.move(to.right - 20, to.centre);
  await page.mouse.down();
  // Let go over the left half of the column, which is after it.
  await page.mouse.move(departs.x + 15, departs.centre, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await boxOf(headerOf(page, 'to'))).right).toBeCloseTo((await boxOf(headerOf(page, 'departs'))).x, 0);
});

test('a dragged selection is outlined, and filled from its left corner', async ({ page }) => {
  // The ticket columns are to the left of what shows first.
  await gridOf(page).evaluate((el) => (el.scrollLeft = -el.scrollWidth));
  await cellOf(page, 0, 'seats').click();
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  await cellOf(page, 0, 'seats').click();
  const cell = await boxOf(cellOf(page, 0, 'seats'));
  const handle = gridOf(page).locator('.gf-fill-handle');
  const corner = await boxOf(handle);
  expect(Math.abs(corner.x - cell.x)).toBeLessThan(3);
  const last = await boxOf(cellOf(page, 2, 'seats'));
  await page.mouse.move(corner.middle, corner.centre);
  await page.mouse.down();
  await page.mouse.move(last.middle, last.centre, { steps: 6 });
  await page.mouse.up();
  for (const row of [0, 1, 2]) await expect(cellOf(page, row, 'seats')).toHaveText('5');

  await cellOf(page, 4, 'comfort').click();
  await cellOf(page, 5, 'seats').click({ modifiers: ['Shift'] });
  await expect(cellOf(page, 4, 'comfort')).toHaveClass(/gf-range-r/);
  await expect(cellOf(page, 5, 'seats')).toHaveClass(/gf-range-l/);
});

test('a drag past the left edge scrolls on', async ({ page }) => {
  const start = await boxOf(cellOf(page, 2, 'from'));
  const view = await boxOf(gridOf(page));
  await page.mouse.move(start.middle, start.centre);
  await page.mouse.down();
  await page.mouse.move(view.x + 6, start.centre, { steps: 8 });
  await expect(cellOf(page, 2, 'meal')).toHaveClass(/gf-cell-range/);
  await page.mouse.up();
  expect(await gridOf(page).evaluate((el) => el.scrollLeft)).toBeLessThan(-100);
});

test('menus hang from the right edge, and move a column the way they say', async ({ page }) => {
  await headerOf(page, 'to').locator('.gf-header-label').focus();
  await page.keyboard.press('Alt+ArrowDown');
  const menu = page.getByRole('menu', { name: 'منزل' });
  await expect(menu).toBeVisible();
  const panel = await boxOf(page.locator('.gf-popover'));
  expect(panel.right).toBeCloseTo((await boxOf(headerOf(page, 'to'))).right, 0);
  await menu.getByRole('menuitem', { name: 'بائیں لے جائیں' }).click();
  await expect
    .poll(async () => (await boxOf(headerOf(page, 'date'))).x - (await boxOf(headerOf(page, 'to'))).right)
    .toBeCloseTo(0, 0);

  await headerOf(page, 'to').locator('.gf-header-label').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await menu.getByRole('menuitemradio', { name: 'بائیں جانب جمائیں' }).or(menu.getByRole('menuitem', { name: 'بائیں جانب جمائیں' })).first().click();
  const view = await gridOf(page).evaluate((el) => el.getBoundingClientRect().left + el.clientLeft);
  await expect.poll(async () => (await boxOf(headerOf(page, 'to'))).x).toBeCloseTo(view, 0);
});

test('the calendar runs from right to left', async ({ page }) => {
  await cellOf(page, 0, 'date').dblclick();
  const day = (name: string) => page.locator('.gf-calendar-cell:not(.gf-calendar-outside)').getByText(name, { exact: true });
  expect((await boxOf(day('2'))).x).toBeLessThan((await boxOf(day('1'))).x);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(cellOf(page, 0, 'date')).toHaveText('2027-03-02');
});

test('a switch of language turns the grid around where it stands', async ({ page }) => {
  await gridOf(page).evaluate((el) => (el.scrollLeft = -300));
  await page.getByRole('combobox', { name: 'Language' }).click();
  await page.getByRole('option', { name: 'English' }).click();
  await expect(headerOf(page, 'from')).toContainText('From');
  const bus = await boxOf(cellOf(page, 0, 'id'));
  expect((await boxOf(cellOf(page, 0, 'from'))).x).toBeCloseTo(bus.right, 0);
  await cellOf(page, 0, 'to').click();
  await page.keyboard.press('ArrowRight');
  await expect(cellOf(page, 0, 'date')).toBeFocused();
});
