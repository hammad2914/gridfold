import { expect, test } from '@playwright/test';
import { toNumber } from './demo-page';

/* The smaller grids of the demo. The big one, of people, is in grid.spec.ts. */

test('the demo offers its grids by name', async ({ page }) => {
  await page.goto('/demo/');
  const grids = page.getByRole('navigation', { name: 'Demo grids' });
  await expect(grids.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');
  for (const name of ['Budget', 'Weather', 'Recipes']) {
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
