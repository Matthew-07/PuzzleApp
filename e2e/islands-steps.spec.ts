import { expect, test } from '@playwright/test';

test('Islands explains its steps, and goes on from one of them', async ({ page }) => {
  await page.goto('/#/new/islands');
  await page.getByText('Play from a seed').click();
  // Medium and hard boards have versions of their own.
  await page.getByLabel('Seed').fill('hard-8x8 · xg7-k74 · v1');
  await page.getByLabel('Seed').press('Enter');
  await expect(page.getByText('from another version')).toBeVisible();
  // Needs every kind of step.
  await page.getByLabel('Seed').fill('hard-8x8 · 3gn-67g · v4');
  await page.getByLabel('Seed').press('Enter');
  await expect(page.locator('.board-input')).toBeVisible();

  await page.getByText('Show solving steps').click();
  await expect(page.getByText(/^1 of \d+: /)).toBeVisible();
  await expect(page.locator('.footnote').first()).toHaveText(/^Difficulty \d\.\d/);
  // There is only one route to choose.
  await expect(page.getByText('Shortest')).toHaveCount(0);

  await page.getByText('How the easiest route adds up').click();
  await page.getByRole('button', { name: /^\d+: Two pairs/ }).click();
  await expect(page.getByText(/^\d+ of \d+: Two pairs/)).toBeVisible();
  await expect(page.locator('.land-pointer.mark-new').first()).toBeVisible();
  await page.getByRole('button', { name: /^\d+: Shared sizes/ }).click();
  await expect(page.locator('.area-number-new').first()).toBeVisible();

  const next = page.getByRole('button', { name: 'Next step' });
  while (await next.isEnabled()) await next.click();
  await expect(page.getByText('That completes the puzzle.')).toBeVisible();

  const heading = (await page.getByText(/^\d+ of \d+: /).textContent())!;
  const marked = page.locator('.mark-filled');
  const given = (await marked.count()) - (await page.locator('.land-pointer.mark-new').count());
  await page.getByRole('button', { name: 'Play from before this step' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(marked).toHaveCount(given);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByText('Show solving steps').click();
  await expect(page.getByText(heading)).toBeVisible();
});
