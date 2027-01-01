import { expect, test, type Page } from '@playwright/test';
import { cellsOfEdge, countEdges, edgesOfCell, placeOfEdge } from '../src/puzzles/edges';
import type { FillMark } from '../src/puzzles/filling';
import { cellsAtDot, findOpenEdges, oppositeEdge } from '../src/puzzles/galaxies/dots';
import { addOpposites, findImplied } from '../src/puzzles/galaxies/play';

interface SavedGame {
  puzzle: { size: number; dots: { x: number; y: number }[]; solution: number[] };
  position: number;
}

/** Reads the saved game. Saving is asynchronous, so poll this before reloading. */
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:galaxies');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

/** Starts a game and returns it with ways to touch its edges. */
async function start(page: Page, board = '7×7') {
  await page.goto('/#/new/galaxies');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await saved(page);
  const { size } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const unit = box.width / size;
  const at = (x: number, y: number) => [box.x + x * unit, box.y + y * unit] as const;
  const tap = (edge: number) => {
    const { x, y, isAcross } = placeOfEdge(size, edge);
    return page.touchscreen.tap(...(isAcross ? at(x + 0.5, y) : at(x, y + 0.5)));
  };
  const line = (edge: number) => page.locator(`.edge-line[data-edge="${edge}"]`);
  return { puzzle, at, tap, line, open: findOpenEdges(size, puzzle.dots) };
}

test('galaxies are drawn, checked and solved', async ({ page }) => {
  const { puzzle, at, tap, line, open } = await start(page);
  const { size, dots, solution } = puzzle;
  const lines = page.locator('.edge-line');
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(page.locator('.galaxy-dot')).toHaveCount(dots.length);
  await expect(page.locator('.galaxy')).toHaveCount(0);

  // A tap on a dot does nothing.
  await page.touchscreen.tap(...at(dots[0]!.x / 2, dots[0]!.y / 2));
  await expect(undo).toBeDisabled();

  // One stroke along two edges next to each other, which can both have a border.
  const first = [...open].find((edge) => open.has(edge + 1) && placeOfEdge(size, edge).x < size - 1)!;
  const { x, y } = placeOfEdge(size, first);
  await page.mouse.move(...at(x, y));
  await page.mouse.down();
  await page.mouse.move(...at(x + 2, y + 0.1));
  await expect(line(first)).toHaveClass(/edge-coming/);
  await page.mouse.up();
  await expect(line(first)).toBeAttached();
  await expect(line(first + 1)).toBeAttached();
  await undo.click();
  await expect(lines).toHaveCount(0);

  const wrong = [...open].find((edge) => !solution.includes(edge))!;
  await tap(wrong);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(line(wrong)).toHaveClass(/mark-wrong/);
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
  await expect(lines).toHaveCount(0);

  const [last, ...others] = solution;
  for (const edge of others) await tap(edge);
  await expect(lines).toHaveCount(others.length);
  await expect(page.locator('.galaxy-finished').first()).toBeAttached();
  // One for the mistake, one for clearing it, and the rest.
  await expect.poll(async () => (await saved(page)).position).toBe(others.length + 2);
  await page.reload();
  await expect(lines).toHaveCount(others.length);
  await tap(last!);
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();
  await expect(page.locator('.galaxy-finished')).toHaveCount(dots.length);
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(lines).toHaveCount(0);
});

test('a cell cut off from every dot is pointed out', async ({ page }) => {
  const { puzzle, tap } = await start(page);
  const { size, dots } = puzzle;
  const taken = new Set(dots.flatMap((dot) => cellsAtDot(size, dot)));
  const cell = Array.from({ length: size * size }, (_, each) => each).find((each) => !taken.has(each))!;
  const around = edgesOfCell(size, cell).filter((edge) => !cellsOfEdge(size, edge).includes(null));
  for (const edge of around) await tap(edge);
  await expect(page.locator(`[data-conflict="${cell}"]`)).toBeAttached();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
});

test('opposite borders come along only with automatic marks', async ({ page }) => {
  const { puzzle, tap, line, open } = await start(page);
  const { size, dots, solution } = puzzle;
  const lines = page.locator('.edge-line');
  const setAutomatic = async () => {
    await page.goto('/#/settings');
    await page.getByText('Automatic marks').click();
    await page.goto('/#/play/galaxies');
    await expect(page.locator('.board-input')).toBeVisible();
  };
  const none = new Array<FillMark>(countEdges(size)).fill('empty');
  const implied = new Set(findImplied(puzzle, none).keys());
  expect(implied.size).toBeGreaterThan(0);
  // An edge beside a dot where the opposite edge can have a border too.
  const isFree = (edge: number | null) => edge !== null && open.has(edge) && !implied.has(edge);
  const [edge, opposite] = dots
    .flatMap((dot) =>
      cellsAtDot(size, dot).flatMap((cell) =>
        edgesOfCell(size, cell).map((each) => [each, oppositeEdge(size, dot, each)!] as const),
      ),
    )
    .find((pair) => pair.every(isFree))!;
  await tap(edge);
  await expect(line(edge)).toBeAttached();
  await expect(lines).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(lines).toHaveCount(0);

  await setAutomatic();
  // Those opposite the outside of the board are there from the start, and can't be changed.
  await expect(lines).toHaveCount(implied.size);
  const [first] = implied;
  await tap(first!);
  await expect(line(first!)).toBeAttached();
  await tap(edge);
  await expect(line(edge)).toBeAttached();
  await expect(line(opposite)).toBeAttached();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(line(edge)).toHaveCount(0);
  await expect(lines).toHaveCount(implied.size);

  // Automatic borders count for solving it.
  for (const each of solution) if ((await line(each).count()) === 0) await tap(each);
  await expect(page.getByText(/^Solved in/)).toBeVisible();
  await expect(lines).toHaveCount(solution.length);
  await setAutomatic();
  await expect(lines).toHaveCount(solution.length);
});

test('crosses give cells the colour of their dot', async ({ page }) => {
  const { puzzle, tap, open } = await start(page, '9×9');
  const { size, dots } = puzzle;
  const taken = new Set(dots.flatMap((dot) => cellsAtDot(size, dot)));
  const edge = [...open].find(
    (each) => cellsOfEdge(size, each).filter((cell) => taken.has(cell!)).length === 1,
  )!;
  await tap(edge);
  await tap(edge);
  await expect(page.locator('.edge-cross')).toHaveCount(1);
  await expect(page.locator('.galaxy-begun')).toHaveCount(1);
});

test('marks that are already there are mirrored once their cell turns out to belong to a dot', async ({
  page,
}) => {
  const { puzzle, tap, line, open } = await start(page);
  const { size, dots, solution } = puzzle;
  await page.goto('/#/settings');
  await page.getByText('Automatic marks').click();
  await page.goto('/#/play/galaxies');
  await expect(page.locator('.board-input')).toBeVisible();

  // Solving it edge by edge, until one brings along a mark that isn't opposite itself.
  const marks = new Array<FillMark>(countEdges(size)).fill('empty');
  const isShown = (edge: number) => page.locator(`.edge-line[data-edge="${edge}"]`).count();
  for (const edge of solution.filter((each) => open.has(each))) {
    const before = findImplied(puzzle, marks);
    if (marks[edge] !== 'empty' || before.has(edge)) continue;
    const { edges } = addOpposites(puzzle, marks, { edges: [edge], mark: 'filled' });
    for (const each of edges) marks[each] = 'filled';
    await tap(edge);
    await expect(line(edge)).toBeAttached();
    const coming = [...findImplied(puzzle, marks)].filter(([each]) => !before.has(each));
    if (coming.length === 0) continue;
    for (const [each] of coming) expect(await isShown(each)).toBe(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    for (const [each] of coming) await expect(line(each)).toHaveCount(0);
    return;
  }
  expect(dots).toEqual([]);
});
