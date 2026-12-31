import { expect, test, type Page } from '@playwright/test';

interface SavedGame {
  puzzle: { size: number; solution: number[]; givens: (number | null)[] };
  moves: unknown[];
  position: number;
  completed: boolean;
}

/** Saving is asynchronous, so poll this. */
const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:sudoku');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

async function startSudoku(page: Page, level = 'Medium') {
  await page.goto('/#/new/sudoku');
  await page.getByText(level, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = await savedGame(page);
  const { size, solution, givens } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const centre = (cell: number) => ({
    x: box.x + (box.width / size) * ((cell % size) + 0.5),
    y: box.y + (box.height / size) * (Math.floor(cell / size) + 0.5),
  });
  const tap = (cell: number) => page.touchscreen.tap(centre(cell).x, centre(cell).y);
  const key = (name: string) => page.getByRole('button', { name, exact: true });
  const open = [...solution.keys()].filter((cell) => givens[cell] === null);
  const digitAt = (cell: number) => page.locator(`.digit[data-cell="${cell}"]`);
  const notesAt = (cell: number) => page.locator(`[data-notes="${cell}"] text`);
  return { solution, givens, open, centre, tap, key, digitAt, notesAt };
}

test('solves a sudoku, first by picking cells and then by picking digits', async ({ page }) => {
  const { solution, open, tap, key } = await startSudoku(page, 'Hard');
  const half = Math.floor(open.length / 2);
  for (const cell of open.slice(0, half)) {
    await tap(cell);
    await key(String(solution[cell])).tap();
  }
  // Lets go of the last cell.
  await tap(open[half - 1]!);
  await expect(page.locator('.cell-selected')).toHaveCount(0);
  for (let digit = 1; digit <= 9; digit++) {
    const cells = open.slice(half).filter((cell) => solution[cell] === digit);
    if (cells.length === 0) continue;
    await key(String(digit)).tap();
    for (const cell of cells) await tap(cell);
  }
  await expect(page.getByText(/^Solved/)).toBeVisible();
  await expect(page.locator('.number-pad')).toHaveCount(0);
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
  expect((await savedGame(page)).moves).toHaveLength(open.length);
});

test('writes notes, erases, and comes back to the same position', async ({ page }) => {
  const { solution, open, tap, key, digitAt, notesAt } = await startSudoku(page);
  const [cell, other] = open as [number, number];
  await tap(cell);
  await key('Note 7').tap();
  await key('Note 2').tap();
  await expect(notesAt(cell)).toHaveText(['2', '7']);
  await expect(key('Note 7')).toHaveAttribute('aria-pressed', 'true');
  await key('Note 7').tap();
  await expect(notesAt(cell)).toHaveText(['2']);

  await key(String(solution[cell])).tap();
  await expect(digitAt(cell)).toHaveText(String(solution[cell]));
  await expect(notesAt(cell)).toHaveCount(0);
  // The digit goes first, which brings back the note.
  await key('Erase').tap();
  await expect(digitAt(cell)).toHaveCount(0);
  await expect(notesAt(cell)).toHaveText(['2']);
  await key('Erase').tap();
  await expect(notesAt(cell)).toHaveCount(0);
  await expect(key('Clear')).toBeDisabled();
  await key('Undo').tap();
  await expect(notesAt(cell)).toHaveText(['2']);

  // A note that is picked up goes in every cell that is tapped.
  await tap(cell);
  await key('Note 5').tap();
  await tap(cell);
  await tap(other);
  await expect(notesAt(cell)).toHaveText(['2', '5']);
  await expect(notesAt(other)).toHaveText(['5']);

  // Five are left after the undo, and then two more.
  await expect.poll(async () => (await savedGame(page)).moves.length).toBe(7);
  await page.reload();
  await expect(notesAt(cell)).toHaveText(['2', '5']);
  await key('Clear').tap();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).tap();
  await expect(page.locator('[data-notes] text')).toHaveCount(0);
  await expect(page.locator('.digit')).toHaveCount(81 - open.length);
});

test('shows equal digits at once, and other mistakes only with Check', async ({ page }) => {
  const { solution, givens, open, tap, key, digitAt } = await startSudoku(page);
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const inSight = (a: number, b: number) =>
    a % 9 === b % 9 ||
    Math.floor(a / 9) === Math.floor(b / 9) ||
    (Math.floor(a / 27) === Math.floor(b / 27) &&
      Math.floor((a % 9) / 3) === Math.floor((b % 9) / 3));
  const seenFrom = (cell: number) =>
    digits.filter((digit) => givens.some((given, at) => given === digit && inSight(cell, at)));

  const cell = open[0]!;
  await tap(cell);
  await key(String(seenFrom(cell)[0])).tap();
  await expect(page.locator(`[data-conflict="${cell}"]`)).toHaveCount(1);
  expect(await page.locator('.conflict-cell').count()).toBeGreaterThan(1);
  await key('Undo').tap();
  await expect(page.locator('.conflict-cell')).toHaveCount(0);

  // Wrong, but not in plain sight.
  const { at, digit } = open
    .flatMap((each) => digits.map((value) => ({ at: each, digit: value })))
    .find((each) => solution[each.at] !== each.digit && !seenFrom(each.at).includes(each.digit))!;
  if (at !== cell) await tap(at);
  await key(String(digit)).tap();
  await expect(digitAt(at)).toHaveText(String(digit));
  await expect(page.locator('.conflict-cell, .digit-wrong')).toHaveCount(0);
  await key('Check').tap();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(digitAt(at)).toHaveClass(/digit-wrong/);
});

test('leaves out notes that a digit rules out, with automatic crosses', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Automatic crosses').click();
  const { solution, open, tap, key, notesAt } = await startSudoku(page);
  const [cell, beside] = open.flatMap((a) =>
    open.filter((b) => b > a && Math.floor(a / 9) === Math.floor(b / 9)).map((b) => [a, b]),
  )[0]! as [number, number];
  const digit = String(solution[cell]);
  await tap(beside);
  await key(`Note ${digit}`).tap({ force: true });
  const before = await notesAt(beside).count();
  await tap(cell);
  await key(digit).tap();
  await expect(notesAt(beside)).toHaveCount(0);
  await tap(beside);
  await expect(key(`Note ${digit}`)).toBeDisabled();
  await key('Undo').tap();
  await expect(notesAt(beside)).toHaveCount(before);
});

test('slides to a cell, and can be played with a keyboard', async ({ page }) => {
  const { centre, open, digitAt, notesAt } = await startSudoku(page);
  const tinted = (cell: number) => page.locator(`.cell-selected[data-tint="${cell}"]`);
  await page.mouse.move(centre(40).x, centre(40).y);
  await page.mouse.down();
  await expect(tinted(40)).toHaveCount(1);
  await page.mouse.move(centre(42).x, centre(42).y);
  await expect(tinted(42)).toHaveCount(1);
  await page.mouse.up();
  await expect(tinted(42)).toHaveCount(1);

  const cell = open[0]!;
  await page.mouse.click(centre(cell).x, centre(cell).y);
  await page.keyboard.press('Shift+Digit3');
  await expect(notesAt(cell)).toHaveText(['3']);
  await page.keyboard.press('8');
  await expect(digitAt(cell)).toHaveText('8');
  await page.keyboard.press('Backspace');
  await expect(digitAt(cell)).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await expect(tinted(cell + 9)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.cell-selected')).toHaveCount(0);
});

test('fits on the screen without scrolling, also with the pause button', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Record my solves').click();
  await startSudoku(page);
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
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('.number-pad')).toHaveCount(0);
});
