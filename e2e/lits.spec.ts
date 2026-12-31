import { expect, test, type Page } from '@playwright/test';

interface SavedGame {
  puzzle: { size: number; areas: number[]; solution: number[] };
  position: number;
}

const storedGame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:lits');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

/** Starts a game and returns it with ways to touch its cells. */
async function start(page: Page, size: string) {
  await page.goto('/#/new/lits');
  await page.getByText(size, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await storedGame(page);
  const box = (await page.locator('.board-input').boundingBox())!;
  const at = (cell: number) =>
    [
      box.x + (box.width * ((cell % puzzle.size) + 0.5)) / puzzle.size,
      box.y + (box.height * (Math.floor(cell / puzzle.size) + 0.5)) / puzzle.size,
    ] as const;
  const tap = (cell: number) => page.touchscreen.tap(...at(cell));
  const drag = async (...cells: number[]) => {
    await page.mouse.move(...at(cells[0]!));
    await page.mouse.down();
    for (const cell of cells.slice(1)) await page.mouse.move(...at(cell));
    await page.mouse.up();
  };
  const pieceOf = (area: number) => puzzle.solution.filter((cell) => puzzle.areas[cell] === area);
  return { puzzle, box, tap, drag, pieceOf };
}

const filled = (page: Page) => page.locator('.mark-filled');
const crosses = (page: Page) => page.locator('.mark-cross');

test('LITS can be drawn, crossed out, checked and solved', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Nuruomino')).toBeVisible();
  const { puzzle, tap, drag, pieceOf } = await start(page, '8×8');
  const { size, areas, solution } = puzzle;

  // Along the top and down the right side: only the area it started in is filled.
  const passed = areas.flatMap((_, cell) => (cell < size || cell % size === size - 1 ? [cell] : []));
  await drag(0, size - 1, size * size - 1);
  await expect(filled(page)).toHaveCount(passed.filter((cell) => areas[cell] === areas[0]).length);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(filled(page)).toHaveCount(0);
  await tap(0);
  // A finger is never as quick as this test, so wait until the tap can be seen.
  await expect(filled(page)).toHaveCount(1);
  await drag(0, size - 1, size * size - 1);
  await expect(crosses(page)).toHaveCount(passed.length);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses(page)).toHaveCount(0);

  // A piece gets its letter with the fourth cell.
  const letters = page.locator('.lits-letter');
  const [last, ...others] = pieceOf(0);
  for (const cell of others) await tap(cell);
  await expect(letters).toHaveCount(0);
  await tap(last!);
  await expect(letters).toHaveCount(1);
  await expect(letters).toHaveText(/^[LITS]$/);
  await expect(page.locator('.conflict-cell')).toHaveCount(0);

  // One cell too many shows at once, and only that one is wrong when checked.
  const extra = areas.findIndex((area, cell) => area === 0 && !solution.includes(cell));
  await tap(extra);
  await expect(letters).toHaveCount(0);
  await expect(page.locator(`.conflict-cell[data-conflict="${extra}"]`)).toHaveCount(1);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(page.locator('.lits-pointer.mark-wrong')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.conflict-cell')).toHaveCount(0);

  // It is still there after closing the app.
  await expect.poll(async () => (await storedGame(page)).position).toBe(4);
  await page.reload();
  await expect(letters).toHaveCount(1);

  for (const cell of solution) if (areas[cell] !== 0) await tap(cell);
  await expect(page.getByText(/^Solved in/)).toBeVisible();
  await expect(letters).toHaveCount(Math.max(...areas) + 1);
});

test('LITS crosses out the rest of an area by itself if asked', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Automatic crosses').click();
  const { puzzle, tap, drag, pieceOf } = await start(page, '10×10');
  const { areas } = puzzle;
  for (const cell of pieceOf(0)) await tap(cell);
  const rest = areas.flatMap((area, cell) => (area === 0 && !pieceOf(0).includes(cell) ? [cell] : []));
  for (const cell of rest) {
    await expect(page.locator(`.mark-automatic[data-cell="${cell}"]`)).toHaveCount(1);
  }
  // They can't be filled.
  await tap(rest[0]!);
  await drag(rest[0]!, areas.lastIndexOf(1));
  await expect(filled(page)).toHaveCount(4);
});

test('two fingers zoom large LITS boards without drawing on them', async ({ page }) => {
  const { box } = await start(page, '12×12');
  const point = (x: number, id: number) => ({ x: box.x + box.width * x, y: box.y + box.height / 2, id });
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  await touch('touchStart', point(0.45, 1));
  await touch('touchStart', point(0.45, 1), point(0.55, 2));
  await touch('touchMove', point(0.4, 1), point(0.6, 2));
  await touch('touchEnd');
  await expect(filled(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

  // Twice as large around the middle, so the left edge now shows column 3.
  await page.touchscreen.tap(box.x + 5, box.y + 5);
  await expect(filled(page)).toHaveAttribute('data-cell', String(3 * 12 + 3));
});

test('LITS can be played from the keyboard', async ({ page }) => {
  await start(page, '8×8');
  await page.locator('.board-keys').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(filled(page)).toHaveAttribute('data-cell', '8');
  await page.keyboard.press('Space');
  await expect(crosses(page)).toHaveAttribute('data-cell', '8');
});
