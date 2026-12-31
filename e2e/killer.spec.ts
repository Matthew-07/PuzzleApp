import { expect, test, type Page } from '@playwright/test';

interface SavedGame {
  puzzle: { size: number; solution: number[]; cages: { cells: number[]; sum: number }[] };
}

const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:killer');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

async function startKiller(page: Page, board: string) {
  await page.goto('/#/new/killer');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await savedGame(page);
  const { size } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const tap = (cell: number) =>
    page.touchscreen.tap(
      box.x + (box.width / size) * ((cell % size) + 0.5),
      box.y + (box.height / size) * (Math.floor(cell / size) + 0.5),
    );
  const key = (name: string) => page.getByRole('button', { name, exact: true });
  return { ...puzzle, tap, key };
}

test('solves a killer sudoku of 6×6', async ({ page }) => {
  const { solution, cages, tap, key } = await startKiller(page, '6×6');
  await expect(page.locator('.cage-label')).toHaveText(cages.map(({ sum }) => String(sum)));
  await expect(page.locator('.digit')).toHaveCount(0);
  await expect(page.locator('.number-key')).toHaveCount(12);
  for (let digit = 1; digit <= 6; digit++) {
    await key(String(digit)).tap();
    for (const [cell, right] of solution.entries()) if (right === digit) await tap(cell);
  }
  await expect(page.getByText(/^Solved/)).toBeVisible();
  await expect(page.locator('.conflict-cell, .conflict-text')).toHaveCount(0);
});

test('points out a cage with the wrong sum at once', async ({ page }) => {
  const { size, cages, tap, key } = await startKiller(page, '9×9');
  // Two different digits that don't make the sum.
  const at = cages.findIndex(({ cells }) => cells.length === 2);
  const { cells, sum } = cages[at]!;
  const second = [2, 3].find((digit) => digit + 1 !== sum)!;
  const label = page.locator(`[data-label="${cells[0]}"]`);
  await tap(cells[0]!);
  await key('1').tap();
  await expect(label).not.toHaveClass(/conflict-text/);
  await tap(cells[1]!);
  await key(String(second)).tap();
  await expect(label).toHaveClass(/conflict-text/);
  await expect(page.locator('.conflict-cell')).toHaveCount(2);
  await key('Undo').tap();
  await expect(page.locator('.conflict-cell, .conflict-text')).toHaveCount(0);
  expect(size).toBe(9);
});

test('fits on the screen without scrolling, with a rule of two lines and the pause button', async ({
  page,
}) => {
  await page.goto('/#/settings');
  await page.getByText('Record my solves').click();
  await startKiller(page, '9×9');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // What the notch and the home indicator of an iPhone 16 Pro take.
  await page.addStyleTag({
    content: '.screen { padding-top: 62px !important; padding-bottom: 34px !important }',
  });
  const room = await page.locator('.content').evaluate((element) => {
    const last = element.lastElementChild!.getBoundingClientRect();
    return element.getBoundingClientRect().bottom - last.bottom;
  });
  expect(room).toBeGreaterThanOrEqual(8);
});
