import { expect, test, type Page } from '@playwright/test';
import { toNumber } from './demo-page';

/* The smaller grids of the demo. The big one, of people, is in grid.spec.ts. */

test('the demo offers its grids by name', async ({ page }) => {
  await page.goto('/demo/');
  const grids = page.getByRole('navigation', { name: 'Demo grids' });
  await expect(grids.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
  for (const name of ['Budget', 'Weather', 'Recipes', 'Timetable', 'Library', 'Right to left']) {
    await grids.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(page.getByRole('grid', { name, exact: true })).toBeVisible();
    await expect(grids.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
  }
});

test('the budget adds up what is typed, and marks what is over the limit', async ({ page }) => {
  await page.goto('/demo/budget/');
  const grid = page.getByRole('grid', { name: 'Budget' });
  const rent = grid.locator('[data-row-index]').filter({ hasText: 'Rent' });
  const cell = (colId: string) => grid.locator(`[data-row-index="${row}"] [data-col-id="${colId}"]`).first();
  const row = await rent.first().getAttribute('data-row-index');
  const dollars = async () => toNumber((await cell('year').textContent())!.replace('$', ''));

  const before = await dollars();
  await expect(cell('Jan')).toHaveText('$3,200');
  await expect(cell('Jan')).not.toHaveClass(/over-limit/);
  await expect(async () => {
    await cell('Jan').click();
    await page.keyboard.type('4200');
    await page.keyboard.press('Enter');
    await expect(cell('Jan')).toHaveText('$4,200', { timeout: 500 });
  }).toPass();
  await expect(cell('Jan')).toHaveClass(/over-limit/);
  expect(await dollars()).toBe(before + 1000);

  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(cell('Jan')).toHaveText('$3,200');
});

test('the weather keeps changing, stays in order, and stops when asked to', async ({ page }) => {
  await page.goto('/demo/weather/');
  const grid = page.getByRole('grid', { name: 'Weather' });
  const readings = () =>
    grid.locator('[data-row-index]').evaluateAll((rows) =>
      rows
        .map((row) => ({ at: Number(row.getAttribute('data-row-index')), text: row.querySelector('.reading')?.textContent }))
        .filter((row) => row.text)
        .sort((a, b) => a.at - b.at)
        .map((row) => parseFloat(row.text!)),
    );
  const first = await readings();
  await expect.poll(readings).not.toEqual(first);

  await page.getByRole('button', { name: 'Pause' }).click();
  const stopped = await readings();
  expect(stopped).toEqual([...stopped].sort((a, b) => b - a));
  await page.waitForTimeout(1500);
  expect(await readings()).toEqual(stopped);
});

test('a recipe opens with a grid of its own', async ({ page }) => {
  await page.goto('/demo/recipes/');
  await expect(page.getByRole('grid', { name: 'Ingredients for Lentil curry' })).toBeVisible();
  await page.getByLabel('Search every column').fill('pie');
  const row = page.locator('[data-row-index="0"]').first();
  await expect(row).toContainText('Chicken pie');
  await row.getByRole('button').first().click();
  await expect(page.getByRole('grid', { name: 'Ingredients for Chicken pie' })).toContainText('Puff pastry');
});

test.describe('the library, whose rows come from a server', () => {
  const open = async (page: Page) => {
    await page.goto('/demo/library/');
    const grid = page.getByRole('grid', { name: 'Library' });
    const cell = (row: number, colId: string) => grid.locator(`[data-row-index="${row}"] [data-col-id="${colId}"]`).first();
    await expect(cell(0, 'title')).toContainText('The ');
    await expect(grid).toHaveAttribute('aria-rowcount', '1000001');
    return { grid, cell };
  };

  test('fetches the rows it is scrolled to, and only those', async ({ page }) => {
    const { grid, cell } = await open(page);
    await cell(0, 'title').click();
    await page.keyboard.press('Control+End');
    await expect(cell(999_999, 'title')).toContainText('The ');
    await expect(grid).not.toHaveAttribute('aria-busy', 'true');
    const fetched = toNumber((await page.locator('.fetched strong').first().textContent())!);
    expect(fetched).toBeLessThanOrEqual(1_000);
  });

  test('keeps the keyboard in a cell while its row loads', async ({ page }) => {
    const { cell } = await open(page);
    await page.locator('summary', { hasText: 'Options' }).click();
    await page.getByRole('combobox', { name: 'Answer time of the server' }).click();
    await page.getByRole('option', { name: 'Slow, 1.5 seconds' }).click();
    await cell(0, 'title').click();
    await page.keyboard.press('Control+ArrowDown');
    await expect(cell(999_999, 'title')).toBeFocused();
    await expect(cell(999_999, 'title').locator('.gf-skeleton')).toBeVisible();
    await expect(cell(999_999, 'title')).toContainText('The ');
    await expect(cell(999_999, 'title')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(cell(999_998, 'title')).toBeFocused();
  });

  test('has the server sort, filter and search', async ({ page }) => {
    const { grid, cell } = await open(page);
    const year = grid.getByRole('columnheader').filter({ hasText: 'Year' });
    await year.getByRole('button', { name: 'Year', exact: true }).click();
    await expect(cell(0, 'year')).toHaveText('1900');
    await page.getByLabel('Search every column').fill('lighthouse nakamura');
    await expect(cell(0, 'author')).toContainText('Nakamura');
    await expect(cell(0, 'title')).toContainText('Lighthouse');
    const found = Number(await grid.getAttribute('aria-rowcount')) - 1;
    expect(found).toBeGreaterThan(10);
    expect(found).toBeLessThan(5_000);
    await page.getByLabel('Search every column').fill('no such book');
    await expect(page.getByText('No rows match the filters')).toBeVisible();
  });

  test('says when rows cannot be loaded, and tries again', async ({ page }) => {
    const { grid, cell } = await open(page);
    await page.locator('summary', { hasText: 'Options' }).click();
    await page.getByLabel('Lose the connection').check();
    await cell(0, 'title').click();
    await page.keyboard.press('Control+End');
    const alert = page.getByRole('alert').filter({ hasText: 'could not be loaded' });
    await expect(alert).toBeVisible();

    await page.locator('summary', { hasText: 'Options' }).click();
    await page.getByLabel('Lose the connection').uncheck();
    await alert.getByRole('button', { name: 'Try again' }).click();
    await expect(cell(999_999, 'title')).toContainText('The ');
    await expect(alert).toHaveCount(0);
    await expect(grid).toBeVisible();
  });
});
