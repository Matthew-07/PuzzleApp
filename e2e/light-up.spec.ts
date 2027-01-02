import { expect, test, type Page } from '@playwright/test';
import { choose } from './menu';

interface SavedGame {
  puzzle: { size: number; solution: number[]; walls: { cell: number; number: number | null }[] };
  position: number;
}

/** The saved game. Saving is asynchronous, so poll this before reloading. */
function loadGame(page: Page): Promise<SavedGame> {
  return page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:light-up');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;
}

/** Starts a game and returns it with ways to touch its cells. */
async function start(page: Page, size = '8×8') {
  await page.goto('/#/new/light-up');
  await page.getByText(size, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await loadGame(page);
  const box = (await page.locator('.board-input').boundingBox())!;
  const centre = (cell: number) =>
    [
      box.x + (box.width * ((cell % puzzle.size) + 0.5)) / puzzle.size,
      box.y + (box.height * (Math.floor(cell / puzzle.size) + 0.5)) / puzzle.size,
    ] as const;
  const tap = (cell: number) => page.touchscreen.tap(...centre(cell));
  const drag = async (...cells: number[]) => {
    await page.mouse.move(...centre(cells[0]!));
    await page.mouse.down();
    for (const cell of cells.slice(1)) await page.mouse.move(...centre(cell));
    await page.mouse.up();
  };
  const walls = new Map(puzzle.walls.map(({ cell, number }) => [cell, number]));
  return { puzzle, walls, box, tap, drag };
}

type Started = Awaited<ReturnType<typeof start>>;

/** Two open cells side by side, neither with a bulb nor beside a number. On 8×8 a few boards have none. */
function findQuietPair({ puzzle: { size, solution }, walls }: Started): [number, number] {
  const isQuiet = (cell: number) => {
    const column = cell % size;
    const around = [cell - size, cell + size, ...(column > 0 ? [cell - 1] : []), ...(column < size - 1 ? [cell + 1] : [])];
    return !walls.has(cell) && !solution.includes(cell) && around.every((next) => (walls.get(next) ?? null) === null);
  };
  for (let cell = 0; cell < size * size; cell++) {
    if (cell % size < size - 1 && isQuiet(cell) && isQuiet(cell + 1)) return [cell, cell + 1];
  }
  throw new Error('No two quiet cells side by side');
}

test('bulbs are placed one at a time, and drags cross out', async ({ page }) => {
  const game = await start(page, '10×10');
  const [first, second] = findQuietPair(game);
  const bulbs = page.locator('.bulb');
  const crosses = page.locator('.mark-cross');

  await game.tap(first);
  await expect(bulbs).toHaveCount(1);
  await expect(page.locator('.lit-cells')).toHaveAttribute('d', /M/);
  await game.tap(first);
  await expect(bulbs).toHaveCount(0);
  await expect(crosses).toHaveCount(1);
  await expect(page.locator('.lit-cells')).toHaveAttribute('d', '');
  // All three taps are one step.
  await game.tap(first);
  await expect(crosses).toHaveCount(0);

  await game.drag(first, second);
  await expect(crosses).toHaveCount(2);
  await expect(bulbs).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(crosses).toHaveCount(2);
  await game.drag(second, first);
  await expect(crosses).toHaveCount(0);

  // Walls can't be marked, and slipping onto one still places the bulb.
  const { size } = game.puzzle;
  const [wall] = [...game.walls.keys()].filter((cell) => cell % size > 0 && !game.walls.has(cell - 1));
  await game.tap(wall!);
  await expect(bulbs.or(crosses)).toHaveCount(0);
  await game.drag(wall! - 1, wall!);
  await expect(bulbs).toHaveCount(1);
});

test('broken rules show at once, and mistakes only with Check', async ({ page }) => {
  const game = await start(page, '10×10');
  const [first, second] = findQuietPair(game);
  const conflicts = page.locator('[data-conflict]');
  await game.tap(first);
  await expect(page.locator('.bulb')).toHaveCount(1);
  await expect(conflicts).toHaveCount(0);
  await expect(page.locator('.mark-wrong')).toHaveCount(0);

  await game.tap(second);
  await expect(conflicts).toHaveCount(2);
  await expect(page.locator('.clash')).toHaveCount(1);
  await expect(page.getByText('Bulbs shine on each other')).toBeVisible();

  await choose(page, 'Check');
  await expect(page.getByText('2 mistakes marked')).toBeVisible();
  await expect(page.locator('.bulb.mark-wrong')).toHaveCount(2);
  await expect(conflicts).toHaveCount(0);
});

test('automatic crosses go beside finished numbers, and lit cells take no bulb', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Automatic marks').click();
  const game = await start(page);
  const { size, solution } = game.puzzle;
  const automatic = page.locator('.mark-automatic');
  const before = await automatic.count();
  const [numbered] = [...game.walls].find(([, number]) => number !== null && number > 0)!;
  const beside = [numbered - size, numbered + size, numbered - 1, numbered + 1].filter(
    (cell) => solution.includes(cell) && (Math.abs(cell - numbered) === size || Math.floor(cell / size) === Math.floor(numbered / size)),
  );
  for (const cell of beside) await game.tap(cell);
  await expect(page.locator('.bulb')).toHaveCount(beside.length);
  await expect(page.locator(`[data-wall="${numbered}"]`)).toHaveClass(/finished/);

  // A cell next to a bulb is lit, so tapping it does nothing.
  const [bulb] = beside;
  const lit = [bulb! - size, bulb! + size].find(
    (cell) => cell >= 0 && cell < size * size && !game.walls.has(cell),
  );
  if (lit !== undefined) {
    await game.tap(lit);
    await expect(page.locator('.bulb')).toHaveCount(beside.length);
  }
  for (const _ of beside) await page.getByRole('button', { name: 'Undo' }).click();
  await expect(automatic).toHaveCount(before);
});

test('a board can be left, continued and solved', async ({ page }) => {
  const game = await start(page, '10×10');
  const [first, ...rest] = game.puzzle.solution;
  await game.tap(first!);
  await expect.poll(async () => (await loadGame(page)).position).toBe(1);
  await page.reload();
  await expect(page.locator('.bulb')).toHaveCount(1);
  for (const cell of rest) await game.tap(cell);
  await expect(page.getByText(/^Solved in/)).toBeVisible();
  await expect(page.locator('[data-conflict]')).toHaveCount(0);

  await page.goto('/#/history');
  await expect(page.getByText(/Light Up/).first()).toBeVisible();
});

test('it works from the keyboard', async ({ page }) => {
  const game = await start(page);
  await page.locator('.board-keys').focus();
  const target = [...Array(64).keys()].find((cell) => !game.walls.has(cell))!;
  await page.keyboard.press('ArrowRight');
  for (let step = 0; step < target; step++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.locator('.bulb')).toHaveAttribute('data-cell', String(target));
});

test('two fingers zoom the largest board without placing a bulb', async ({ page }) => {
  const { box, walls } = await start(page, '12×12');
  const point = (x: number, y: number, id: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id });
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  const grid = page.locator('.board-grid');
  const before = (await grid.boundingBox())!.width;
  await touch('touchStart', point(0.45, 0.5, 1));
  await touch('touchStart', point(0.45, 0.5, 1), point(0.55, 0.5, 2));
  await touch('touchMove', point(0.4, 0.5, 1), point(0.6, 0.5, 2));
  await touch('touchMove', point(0.375, 0.5, 1), point(0.625, 0.5, 2));
  await touch('touchEnd', point(0.375, 0.5, 1));
  await touch('touchEnd');
  await expect(page.locator('.bulb')).toHaveCount(0);
  expect((await grid.boundingBox())!.width / before).toBeCloseTo(2.5, 1);

  // It shows 4.8 by 4.8 cells, from 3.6 on.
  const open = [4, 5, 6, 7].flatMap((row) => [4, 5, 6, 7].map((column) => row * 12 + column)).find((cell) => !walls.has(cell))!;
  const place = (at: number) => (at + 0.5 - 3.6) / 4.8;
  const { x, y } = point(place(open % 12), place(Math.floor(open / 12)), 3);
  await page.touchscreen.tap(x, y);
  await expect(page.locator('.bulb')).toHaveAttribute('data-cell', String(open));
});
