import { expect, test, type Page } from '@playwright/test';
import { choose } from './menu';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/#/new/nonograms');
  await page.getByText('Play from a seed').click();
  await page.getByLabel('Seed').fill('8x8 · i43-ccx · v1');
  await page.getByLabel('Seed').press('Enter');
  await expect(page.locator('.board-input')).toBeVisible();
});

test('goes through the steps of a puzzle without a score', async ({ page }) => {
  await choose(page, 'Solving steps');
  const heading = page.locator('.step-heading');
  await expect(heading).toContainText('1 of');
  await expect(heading).toContainText(/(Row|Column)s? \d/);
  await expect(page.getByText('Difficulty')).toHaveCount(0);
  await expect(page.getByText('How the easiest route adds up')).toHaveCount(0);

  await page.getByText('Easiest', { exact: true }).click();
  await button(page, 'Next step').click();
  await expect(heading).toContainText('2 of');
  await button(page, 'Play from before this step').click();
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(page.locator('.mark-filled').first()).toBeVisible();
});

test('hints alone finish a puzzle', async ({ page }) => {
  for (let left = 60; left > 0; left--) {
    await choose(page, 'Hint');
    await expect(page.locator('.hint')).toContainText('?');
    await button(page, 'Explain').click();
    await button(page, 'Fill it in').click();
    await expect(page.locator('.hint')).toHaveCount(0);
    if ((await page.locator('.finish').count()) > 0) break;
  }
  await expect(page.locator('.finish-title')).toContainText('Solved');
});
