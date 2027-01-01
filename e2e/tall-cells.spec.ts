import { expect, test, type Locator, type Page } from '@playwright/test';

/* Cells that several rows share, in the timetable of the demo and in the guide. */

const box = async (locator: Locator) => (await locator.boundingBox())!;

const open = async (page: Page) => {
  await page.goto('/demo/timetable/');
  const grid = page.getByRole('grid', { name: 'Timetable' });
  const cell = (row: number, colId: string) => grid.locator(`[data-row-index="${row}"] [data-col-id="${colId}"]`).first();
  await expect(cell(0, 'day')).toHaveText('Monday');
  return { grid, cell };
};

test('a day and a time are as tall as their rows, and line up with them', async ({ page }) => {
  const { cell } = await open(page);
  // Monday has two classes at nine, and three at half past ten.
  await expect(cell(0, 'time')).toHaveText('09:00');
  await expect(cell(0, 'time')).toHaveAttribute('aria-rowspan', '2');
  await expect(cell(2, 'time')).toHaveText('10:30');
  await expect(cell(2, 'time')).toHaveAttribute('aria-rowspan', '3');
  await expect(cell(1, 'time')).toHaveCount(0);

  const [time, first, last, day, header] = await Promise.all([
    box(cell(2, 'time')),
    box(cell(2, 'name')),
    box(cell(4, 'name')),
    box(cell(0, 'day')),
    box(page.getByRole('columnheader').filter({ hasText: 'Time' })),
  ]);
  expect(Math.abs(time.y - first.y)).toBeLessThan(1.5);
  expect(Math.abs(time.y + time.height - last.y - last.height)).toBeLessThan(1.5);
  expect(Math.abs(time.x - header.x)).toBeLessThan(1.5);
  expect(Math.abs(time.x - day.x - day.width)).toBeLessThan(1.5);
});

test('the name of a day stays in view until its rows have gone', async ({ page }) => {
  const { grid, cell } = await open(page);
  const name = cell(0, 'day').locator('.gf-cell-content');
  const before = await box(name);
  await grid.evaluate((el) => (el.scrollTop = 200));
  await expect.poll(async () => Math.abs((await box(name)).y - before.y)).toBeLessThan(1.5);
  // The rows under it have moved.
  await expect.poll(async () => (await box(cell(8, 'name'))).y).toBeLessThan(before.y + 8 * 36 - 150);

  await grid.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(grid.locator('[data-col-id="day"]', { hasText: 'Saturday' })).toBeVisible();
  await expect(grid.locator('.gf-body [data-col-id="day"]', { hasText: 'Monday' })).toHaveCount(0);
});

test('the keyboard passes a tall cell in one step and comes back to the row it left', async ({ page }) => {
  const { cell } = await open(page);
  await expect(async () => {
    await cell(3, 'name').click();
    await expect(cell(3, 'name')).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('ArrowLeft');
  await expect(cell(2, 'time')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(cell(3, 'name')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await expect(cell(0, 'time')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(cell(5, 'time')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(cell(0, 'day')).toBeFocused();
});

test('a click low in a tall cell keeps to the row beside it', async ({ page }) => {
  const { cell } = await open(page);
  const row = await box(cell(6, 'name'));
  const day = await box(cell(0, 'day'));
  await expect(async () => {
    await page.mouse.click(day.x + 40, row.y + row.height / 2);
    await expect(cell(0, 'day')).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(cell(6, 'name')).toBeFocused();
});

test('a drag selects whole cells, and the status bar counts each one once', async ({ page }) => {
  const { grid, cell } = await open(page);
  const from = await box(cell(3, 'name'));
  const to = await box(cell(2, 'time'));
  await page.mouse.move(from.x + 40, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(to.x + 30, to.y + 50, { steps: 6 });
  await page.mouse.up();
  await expect(cell(2, 'time')).toHaveClass(/gf-range-t.*gf-range-b/);
  await expect(grid.locator('.gf-cell-range')).toHaveCount(4);
  await expect(page.locator('.gf-status-bar, .gf-footer').first()).toContainText(/Count\s*4$/);
});

test('a teacher changed in a tall cell is changed in every row, and one undo takes it back', async ({ page }) => {
  const { cell } = await open(page);
  await page.getByRole('combobox', { name: 'Arrange by' }).click();
  await page.getByRole('option', { name: 'Teacher' }).click();
  await expect(cell(0, 'teacher')).toHaveText('Amara Lind');
  const rows = await cell(0, 'teacher').getAttribute('aria-rowspan');

  await cell(0, 'teacher').click();
  await page.keyboard.press('Enter');
  await page.getByRole('option', { name: 'Ines Falk' }).click();
  await expect(cell(0, 'teacher')).toHaveText('Ines Falk');
  await expect(cell(0, 'teacher')).toHaveAttribute('aria-rowspan', rows!);
  await expect(cell(0, 'teacher')).toBeFocused();
  await page.keyboard.press('Control+z');
  await expect(cell(0, 'teacher')).toHaveText('Amara Lind');
});

test('emptying a tall cell takes it apart, and focus stays in the grid', async ({ page }) => {
  await page.goto('/docs/columns/');
  const grid = page.getByRole('grid').filter({ hasText: 'Wednesday' });
  const cell = (row: number, colId: string) => grid.locator(`[data-row-index="${row}"] [data-col-id="${colId}"]`).first();
  await grid.scrollIntoViewIfNeeded();
  await expect(async () => {
    await cell(0, 'day').click();
    await expect(cell(0, 'day')).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.press('Delete');
  await expect(cell(0, 'day')).toHaveText('');
  await expect(cell(1, 'day')).toHaveText('');
  // The click was beside the second row. All three stay selected.
  await expect(cell(1, 'day')).toBeFocused();
  await expect(grid.locator('.gf-cell-range')).toHaveCount(3);
  await page.keyboard.press('Control+z');
  await expect(cell(0, 'day')).toHaveText('Monday');
  await expect(cell(0, 'day')).toHaveAttribute('aria-rowspan', '3');
  await expect(cell(0, 'day')).toBeFocused();
});
