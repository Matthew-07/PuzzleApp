import { expect, test, type Page } from '@playwright/test';

/** The newer puzzles, with their largest board and how their solution is written as moves. */
const puzzles = [
  { id: 'light-up', size: 12, toMoves: fill },
  { id: 'lits', size: 12, toMoves: fill },
  { id: 'slitherlink', size: 11, toMoves: draw },
  { id: 'galaxies', size: 11, toMoves: draw },
  { id: 'sudoku', size: 9, toMoves: write },
  { id: 'skyscrapers', size: 8, toMoves: write },
  { id: 'calcudoku', size: 8, toMoves: write },
  { id: 'killer', size: 9, toMoves: write },
];

function fill(solution: number[]): unknown[] {
  return [{ cells: solution, mark: 'filled' }];
}
function draw(solution: number[]): unknown[] {
  return [{ edges: solution, mark: 'filled' }];
}
function write(solution: number[]): unknown[] {
  return solution.map((value, cell) => ({ cell, value }));
}

/** Changes a saved value. */
const change = (page: Page, key: string, changes: object) =>
  page.evaluate(
    ([name, more]) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const store = open.result.transaction('kv', 'readwrite').objectStore('kv');
          const request = store.get(name);
          request.onsuccess = () => {
            store.put({ ...request.result, ...more }, name).onsuccess = () => resolve();
          };
        };
      }),
    [key, changes] as const,
  );

const readSolution = (page: Page, key: string) =>
  page.evaluate(
    (name) =>
      new Promise<number[]>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get(name);
          request.onsuccess = () => resolve(request.result.puzzle.solution);
        };
      }),
    key,
  );

for (const { id, size, toMoves } of puzzles) {
  test(`a finished board of ${id} can be seen as a whole`, async ({ page }) => {
    // Recording adds the question of how hard it felt, so that the least room is left.
    await page.goto('/#/settings');
    await page.getByText('Record my solves').click();
    await page.goto(`/#/new/${id}`);
    await page.getByText(`${size}×${size}`, { exact: true }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.locator('.board-input')).toBeVisible();
    const moves = toMoves(await readSolution(page, `game:${id}`));
    // Leaving saves the game once more, so it is changed from another screen.
    await page.goto('/#/settings');
    await expect(page.getByText('Record my solves')).toBeVisible();
    await page.waitForTimeout(200);
    await change(page, `game:${id}`, { moves, position: moves.length, completed: true });
    await page.goto(`/#/play/${id}`);
    await expect(page.getByText('How hard did it feel?')).toBeVisible();
    await expect(page.locator('.number-pad')).toHaveCount(0);

    for (const height of [874, 781, 700]) {
      await page.setViewportSize({ width: 402, height });
      const header = (await page.locator('.header').boundingBox())!;
      const board = (await page.locator('.board').boundingBox())!;
      const footer = (await page.locator('.footer').boundingBox())!;
      expect(board.y).toBeGreaterThanOrEqual(header.y + header.height - 0.5);
      expect(board.y + board.height).toBeLessThanOrEqual(footer.y + 0.5);
    }
  });
}
