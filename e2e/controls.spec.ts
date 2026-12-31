import { expect, test } from '@playwright/test';
import { DemoPage } from './demo-page';

test.describe('a box for a date', () => {
  test('filters by a day picked with the keyboard, or typed', async ({ page }) => {
    await page.goto('/docs/sorting-and-filtering/');
    const grid = page.getByRole('grid').first();
    const box = grid.getByRole('textbox', { name: 'Filter: Joined' });
    // The box is in the page before its scripts have run, so what is typed first may be lost.
    await expect(async () => {
      await box.fill('');
      await box.fill('2021/8/1');
      await expect(grid.locator('[data-row-index]')).toHaveCount(0, { timeout: 1000 });
    }).toPass();

    await box.press('ArrowDown');
    const calendar = page.getByRole('dialog', { name: 'Choose a date' });
    await expect(calendar.getByRole('gridcell', { name: 'Sunday, August 1, 2021' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(calendar).toBeHidden();
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('2021-08-02');
    await expect(grid.getByText('Bram Visser')).toBeVisible();
    await expect(grid.getByText('Ada Okafor')).toBeHidden();

    // Half a date leaves the filter alone, and the box goes back to what is in effect.
    await box.fill('2021-0');
    await box.blur();
    await expect(box).toHaveValue('2021-08-02');

    await box.press('ArrowDown');
    await calendar.getByRole('button', { name: 'Clear' }).click();
    await expect(box).toHaveValue('');
    await expect(grid.getByText('Ada Okafor')).toBeVisible();
  });

  test('reaches another year in a few clicks', async ({ page }) => {
    await page.goto('/docs/sorting-and-filtering/');
    const grid = page.getByRole('grid').first();
    const box = grid.getByRole('textbox', { name: 'Filter: Joined' });
    await grid.getByRole('button', { name: 'Choose a date: Filter: Joined' }).click();
    const calendar = page.getByRole('dialog', { name: 'Choose a date' });
    const title = calendar.locator('.gf-calendar-title');
    await title.click();
    await title.click();
    await calendar.getByRole('gridcell', { name: '2021', exact: true }).click();
    await calendar.getByRole('gridcell', { name: 'August 2021' }).click();
    await calendar.getByRole('gridcell', { name: 'Monday, August 2, 2021' }).click();
    await expect(box).toHaveValue('2021-08-02');
  });

  test('changes a cell, and leaves it alone on Escape', async ({ page }) => {
    await page.goto('/docs/editing/');
    const grid = page.getByRole('grid').first();
    const cell = grid.locator('[data-row-index="1"] [data-col-id="joined"]').first();
    const calendar = page.getByRole('dialog', { name: 'Choose a date' });
    await cell.dblclick();
    await expect(calendar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(calendar).toBeHidden();
    await expect(cell).toHaveText('2 Aug 2021');
    await expect(cell).toBeFocused();

    await page.keyboard.press('Enter');
    await calendar.getByRole('button', { name: 'Next' }).click();
    await calendar.getByRole('gridcell', { name: 'Wednesday, September 15, 2021' }).click();
    await expect(cell).toHaveText('15 Sep 2021');
    await expect(cell).toBeFocused();

    await page.keyboard.press('Enter');
    await page.keyboard.type('2020-02-29');
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText('29 Feb 2020');
  });
});

test.describe('a dropdown', () => {
  test('changes a cell with the mouse and with the first letters of a choice', async ({ page }) => {
    await page.goto('/docs/editing/');
    const grid = page.getByRole('grid').first();
    const cell = grid.locator('[data-row-index="1"] [data-col-id="department"]').first();
    await cell.dblclick();
    await page.getByRole('option', { name: 'Support' }).click();
    await expect(cell).toHaveText('Support');
    await expect(cell).toBeFocused();

    await page.keyboard.press('e');
    await expect(page.getByRole('listbox', { name: 'Department' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText('Engineering');

    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(cell).toHaveText('Engineering');
    await expect(cell).toBeFocused();
  });

  test('closes before the filter panel it is in', async ({ page }) => {
    const demo = new DemoPage(page);
    await demo.open();
    await demo.header('Salary').hover();
    await demo.grid.getByRole('button', { name: 'Filter: Salary' }).first().click();
    const panel = page.getByRole('dialog', { name: 'Filter: Salary' });
    const comparison = panel.getByRole('combobox').first();
    await comparison.click();
    await page.getByRole('option', { name: 'Greater than', exact: true }).click();
    await expect(panel).toBeVisible();
    await expect(comparison).toHaveText('Greater than');

    await comparison.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });
});

test('a laptop shows a good number of rows', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const demo = new DemoPage(page);
  await demo.open();
  const viewport = (await demo.grid.boundingBox())!;
  const total = (await demo.grid.locator('.gf-pinned-rows-bottom').boundingBox())!;
  const row = (await demo.row(0).boundingBox())!;
  expect((total.y - row.y) / row.height).toBeGreaterThan(7);
  expect(viewport.y + viewport.height).toBeLessThan(650);
});
