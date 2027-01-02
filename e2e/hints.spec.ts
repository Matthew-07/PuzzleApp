import { expect, test, type Page } from '@playwright/test';
import { choose } from './menu';

async function start(page: Page, puzzle: string, code: string): Promise<void> {
  await page.goto(`/#/new/${puzzle}`);
  await page.getByText('Play from a seed').click();
  await page.getByLabel('Seed').fill(code);
  await page.getByLabel('Seed').press('Enter');
  await expect(page.locator('.board-input')).toBeVisible();
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('a hint first asks a question, then explains and fills in the step', async ({ page }) => {
  await start(page, 'islands', 'hard-8x8 · 3gn-67g · v4');
  const land = page.locator('.board-area .mark-filled');
  const frame = page.locator('.board-frame');
  const card = page.locator('.hint');

  await choose(page, 'Hint');
  await expect(card).toContainText('?');
  await expect(frame).toBeAttached();
  await expect(page.locator('.land-pointer.mark-new')).toHaveCount(0);
  await button(page, 'Close').click();
  await expect(card).toHaveCount(0);
  await expect(frame).toHaveCount(0);

  await choose(page, 'Hint');
  await button(page, 'Explain').click();
  await expect(card).not.toContainText('?');
  await expect(page.locator('.board-input')).toBeHidden();
  await button(page, 'Fill it in').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(button(page, 'Undo')).toBeEnabled();
  await button(page, 'Undo').click();
  await expect(button(page, 'Undo')).toBeDisabled();
  await expect(land).toHaveCount(0);
});

test('the board can be played with a hint on it, which ends the hint', async ({ page }) => {
  await start(page, 'islands', 'hard-8x8 · 3gn-67g · v4');
  await choose(page, 'Hint');
  await expect(page.locator('.hint')).toBeVisible();
  const box = (await page.locator('.board-input').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2 + 5, box.y + box.height / 2 + 5);
  await expect(page.locator('.hint')).toHaveCount(0);
  await expect(button(page, 'Undo')).toBeEnabled();
});

test('a what-if is explained one link at a time', async ({ page }) => {
  await start(page, 'parks', 'k1-expert-9 · t6x-p3p · v1');
  await choose(page, 'Solving steps');
  await page.getByText('Easiest', { exact: true }).click();
  const heading = page.locator('.step-heading strong');
  while (!(await heading.textContent())?.includes('What if')) await button(page, 'Next step').click();
  await expect(heading).toContainText(/What if, 1 of \d/);
  await button(page, 'Next step').click();
  await expect(heading).toContainText(/What if, 2 of \d/);
  await button(page, 'Play from before this step').click();

  const card = page.locator('.hint');
  const imagined = page.locator('.mark-imagined');
  await choose(page, 'Hint');
  await expect(card).toContainText('What would follow');
  await button(page, 'Explain').click();
  await expect(card).toContainText('Suppose');
  await expect(imagined).toHaveCount(2);
  await button(page, 'Next').click();
  await expect(card).not.toContainText('Suppose');
  await button(page, 'Previous').click();
  await expect(card).toContainText('Suppose');
  await expect(button(page, 'Previous')).toHaveCount(0);
  while ((await button(page, 'Next').count()) > 0) await button(page, 'Next').click();
  await expect(card).toContainText('So tree 1 can’t be there.');
  await button(page, 'Fill it in').click();
  await expect(card).toHaveCount(0);
  await expect(button(page, 'Undo')).toBeEnabled();
});

test('mistakes come before hints, and hints alone finish a puzzle', async ({ page }) => {
  await start(page, 'parks', 'k1-medium-8 · 36w-346 · v1');
  // Two trees in one corner can't both be right.
  const box = (await page.locator('.board-input').boundingBox())!;
  for (const column of [0, 1]) {
    for (let tap = 0; tap < 2; tap++) {
      await page.touchscreen.tap(box.x + (box.width / 8) * (column + 0.5), box.y + box.height / 16);
    }
  }
  await choose(page, 'Hint');
  await expect(page.getByText(/^First fix the .*marked mistakes?$/)).toBeVisible();
  await expect(page.locator('.mark-wrong').first()).toBeVisible();
  await expect(page.locator('.hint')).toHaveCount(0);
  while (await button(page, 'Undo').isEnabled()) await button(page, 'Undo').click();

  for (;;) {
    await choose(page, 'Hint');
    await button(page, 'Explain').click();
    await button(page, 'Fill it in').click();
    await expect(page.locator('.hint')).toHaveCount(0);
    if ((await page.locator('.finish').count()) > 0) break;
  }
  await expect(page.locator('.finish-title')).toContainText('Solved');
});
