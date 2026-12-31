import { expect, test, type Page } from '@playwright/test';
import { edgesAtPoint, edgesOfCell, placeOfEdge, pointsOfEdge } from '../src/puzzles/edges';

interface SavedGame {
  puzzle: { size: number; numbers: (number | null)[]; solution: number[] };
  position: number;
}

/** Reads the saved game. Saving is asynchronous, so poll this before reloading. */
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:slitherlink');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

/** Room around the cells that can be touched too. */
const margin = 0.3;

/** Starts a game and returns it with ways to touch its edges. */
async function start(page: Page, board = '7×7') {
  await page.goto('/#/new/slitherlink');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await saved(page);
  const { size } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const unit = box.width / (size + 2 * margin);
  const at = (x: number, y: number) =>
    [box.x + (x + margin) * unit, box.y + (y + margin) * unit] as const;
  const middle = (edge: number) => {
    const { x, y, isAcross } = placeOfEdge(size, edge);
    return isAcross ? at(x + 0.5, y) : at(x, y + 0.5);
  };
  const tap = (edge: number) => page.touchscreen.tap(...middle(edge));
  const line = (edge: number) => page.locator(`.edge-line[data-edge="${edge}"]`);
  return { puzzle, at, middle, tap, line, unit };
}

/** The grid points along the loop, ending where it started. */
function walk(size: number, solution: readonly number[]): number[] {
  const left = new Set(solution);
  const points = [pointsOfEdge(size, solution[0]!)[0]];
  while (left.size > 0) {
    const point = points.at(-1)!;
    const edge = edgesAtPoint(size, point).find((each) => left.has(each))!;
    left.delete(edge);
    points.push(pointsOfEdge(size, edge).find((each) => each !== point)!);
  }
  return points;
}

test('lines are drawn by tapping and dragging, checked and solved', async ({ page }) => {
  const { puzzle, at, middle, tap, line } = await start(page);
  const { size, solution } = puzzle;
  const lines = page.locator('.edge-line');
  const crosses = page.locator('.edge-cross');
  const undo = page.getByRole('button', { name: 'Undo' });

  // A quick second tap makes it a cross, which is still one step to undo.
  const [above, right] = edgesOfCell(size, size + 1);
  await tap(above);
  await expect(line(above)).toBeAttached();
  await tap(above);
  await expect(lines).toHaveCount(0);
  await expect(crosses).toHaveCount(1);
  await undo.click();
  await expect(crosses).toHaveCount(0);
  await expect(undo).toBeDisabled();

  // Around two sides of a cell, and only for real once the finger is lifted.
  await page.mouse.move(...at(1, 1));
  await page.mouse.down();
  await page.mouse.move(...at(2, 1.1));
  await page.mouse.move(...at(1.9, 2));
  await expect(page.locator('.edge-line.edge-coming')).toHaveCount(2);
  await expect(undo).toBeDisabled();
  await page.mouse.up();
  await expect(line(above)).toBeAttached();
  await expect(line(right)).toBeAttached();
  await undo.click();
  await expect(lines).toHaveCount(0);

  const wrong = Array.from({ length: size }, (_, edge) => edge).find(
    (edge) => !solution.includes(edge),
  );
  const mistake = wrong ?? edgesOfCell(size, size).find((edge) => !solution.includes(edge))!;
  await tap(mistake);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(line(mistake)).toHaveClass(/mark-wrong/);
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
  await expect(lines).toHaveCount(0);

  // The first half in one stroke, and the rest after opening the app again.
  const points = walk(size, solution);
  const half = Math.floor(points.length / 2);
  const placeOf = (point: number) => at(point % (size + 1), Math.floor(point / (size + 1)));
  await page.mouse.move(...placeOf(points[0]!));
  await page.mouse.down();
  for (const point of points.slice(1, half)) await page.mouse.move(...placeOf(point));
  await page.mouse.up();
  await expect(lines).toHaveCount(half - 1);
  await expect.poll(async () => (await saved(page)).position).toBe(3);
  await page.reload();
  await expect(lines).toHaveCount(half - 1);
  for (const edge of solution) {
    if ((await line(edge).count()) === 0) await page.mouse.click(...middle(edge));
  }
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();
  await expect(page.locator('.loop-inside')).toBeVisible();
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(lines).toHaveCount(0);
});

test('broken rules show at once, and automatic crosses only if wanted', async ({ page }) => {
  const { puzzle, tap, line } = await start(page);
  const { size, numbers } = puzzle;
  // Every edge of a cell with a number, which is always one too many.
  const cell = numbers.findIndex((number) => number !== null);
  const edges = edgesOfCell(size, cell);
  for (const edge of edges) await tap(edge);
  await expect(page.locator(`.loop-number[data-cell="${cell}"]`)).toHaveClass(/conflict-text/);
  await expect(line(edges[0])).toHaveClass(/conflict-line/);
  await expect(page.getByText('The loop is closed too early')).toBeVisible();
  await expect(page.locator('.mark-automatic')).toHaveCount(0);

  await page.goto('/#/settings');
  await page.getByText('Automatic crosses').click();
  await page.goto('/#/play/slitherlink');
  await expect(line(edges[0])).toBeAttached();
  // At least those that lead away from the loop.
  await expect(page.locator('.mark-automatic').first()).toBeAttached();
  const automatic = Number(await page.locator('.mark-automatic').first().getAttribute('data-edge'));
  await tap(automatic);
  await expect(line(automatic)).toHaveCount(0);
});

test('large boards zoom with two fingers, also while touching an edge', async ({ page }) => {
  const { at, unit } = await start(page, '9×9');
  const lines = page.locator('.edge-line');
  const board = page.locator('.board-input');
  const touch = (type: string, pointerId: number, [clientX, clientY]: readonly [number, number]) =>
    board.dispatchEvent(type, {
      pointerId, clientX, clientY, pointerType: 'touch', isPrimary: pointerId === 1, bubbles: true,
    });
  await touch('pointerdown', 1, at(3.5, 4));
  await expect(page.locator('.edge-touched')).toHaveCount(1);
  await touch('pointerdown', 2, at(5.5, 4));
  await touch('pointermove', 1, at(2.5, 4));
  await touch('pointermove', 2, at(6.5, 4));
  await touch('pointerup', 2, at(6.5, 4));
  await touch('pointerup', 1, at(2.5, 4));
  await expect(lines).toHaveCount(0);

  // Twice as large around the place between the fingers.
  await page.touchscreen.tap(...at(4.5, 4));
  await expect(lines).toHaveCount(1);
  expect((await lines.boundingBox())!.width).toBeGreaterThan(1.8 * unit);
  await page.touchscreen.tap(...at(4.5, 6));
  await expect(lines).toHaveCount(2);
});

test('lines can be drawn from the keyboard', async ({ page }) => {
  const { puzzle, line } = await start(page);
  await page.locator('.board-keys').focus();
  // The first key only shows the cursor in the corner.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('d');
  await expect(line(edgesOfCell(puzzle.size, puzzle.size)[1])).toBeAttached();
  await page.keyboard.press('d');
  await expect(page.locator('.edge-line')).toHaveCount(0);
  await expect(page.locator('.edge-cross')).toHaveCount(1);
});
