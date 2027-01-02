import { expect, test, type Page } from '@playwright/test';
import { choose } from './menu';

interface SavedGame {
  puzzle: {
    size: number;
    solution: number[];
    cages: { cells: number[]; operation: string; target: number }[];
  };
  position: number;
}

/** Saving is asynchronous, so poll this. */
const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:calcudoku');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

async function startCalcudoku(page: Page, board = '5×5') {
  await page.goto('/#/new/calcudoku');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { size, solution, cages } = (await savedGame(page)).puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const tap = (cell: number) =>
    page.touchscreen.tap(
      box.x + (box.width / size) * ((cell % size) + 0.5),
      box.y + (box.height / size) * (Math.floor(cell / size) + 0.5),
    );
  const key = (name: string) => page.getByRole('button', { name, exact: true });
  const write = async (cell: number, digit: number) => {
    await tap(cell);
    await key(String(digit)).tap();
  };
  return { size, solution, cages, tap, key, write };
}

test('solves a board, and says what each cage has to make', async ({ page }) => {
  const { solution, cages, write } = await startCalcudoku(page);
  await expect(page.locator('.cage-label')).toHaveCount(cages.length);
  for (const { cells, operation, target } of cages) {
    await expect(page.locator(`[data-label="${cells[0]}"]`)).toHaveText(`${target}${operation}`);
  }
  for (const [cell, digit] of solution.entries()) {
    await write(cell, digit);
    await expect(page.locator('.conflict-cell')).toHaveCount(0);
  }
  await expect(page.getByText(/^Solved/)).toBeVisible();
});

test('shows a cage with the wrong result at once, and comes back to it', async ({ page }) => {
  let game = await startCalcudoku(page);
  const findPair = () => game.cages.find(({ cells }) => cells.length === 2);
  // Now and then a board has none.
  while (!findPair()) game = await startCalcudoku(page);
  const { size, solution, key, write } = game;
  // Two other digits that differ, but make something else.
  const makes = (operation: string, a: number, b: number) => {
    const [high, low] = [Math.max(a, b), Math.min(a, b)];
    return { '+': a + b, '−': high - low, '×': a * b, '÷': high / low }[operation];
  };
  const cage = findPair()!;
  const [first, second] = cage.cells as [number, number];
  const wrong = Array.from({ length: size }, (_, index) => index + 1).find(
    (digit) =>
      digit !== solution[first] && makes(cage.operation, solution[first]!, digit) !== cage.target,
  )!;
  await write(first, solution[first]!);
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
  await write(second, wrong);
  await expect(page.locator('.conflict-cell')).toHaveCount(2);
  await choose(page, 'Check');
  await expect(page.getByText('1 mistake marked')).toBeVisible();

  await expect.poll(async () => (await savedGame(page)).position).toBe(2);
  await page.reload();
  await expect(page.locator('.conflict-cell')).toHaveCount(2);
  await key('Undo').tap();
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
});

for (const board of ['5×5', '6×6', '7×7', '8×8']) {
  test(`fits on the screen without scrolling at ${board}`, async ({ page }) => {
    await startCalcudoku(page, board);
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
}
