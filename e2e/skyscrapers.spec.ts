import { expect, test, type Page } from '@playwright/test';

interface SavedGame {
  puzzle: { size: number; solution: number[]; clues: (number | null)[] };
  position: number;
}

/** Saving is asynchronous, so poll this. */
const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get('game:skyscrapers');
          request.onsuccess = () => resolve(request.result);
        };
      }),
  ) as Promise<SavedGame>;

async function startSkyscrapers(page: Page, board = '5×5') {
  await page.goto('/#/new/skyscrapers');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { size, solution, clues } = (await savedGame(page)).puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const tap = (cell: number) =>
    page.touchscreen.tap(
      box.x + (box.width / size) * ((cell % size) + 0.5),
      box.y + (box.height / size) * (Math.floor(cell / size) + 0.5),
    );
  const key = (name: string) => page.getByRole('button', { name, exact: true });
  const write = async (cell: number, height: number) => {
    await tap(cell);
    await key(String(height)).tap();
  };
  const clueAt = (clue: number) => page.locator(`[data-clue="${clue}"] text`);
  const tapClue = async (clue: number) => {
    const square = (await page.locator(`[data-clue="${clue}"] rect`).boundingBox())!;
    await page.touchscreen.tap(square.x + square.width / 2, square.y + square.height / 2);
  };
  /** The clues that are there, as numbers of places around the board. */
  const shown = [...clues.keys()].filter((clue) => clues[clue] !== null);
  return { size, solution, clues, shown, tap, key, write, clueAt, tapClue };
}

test('solves a board, and clues fade once they are right', async ({ page }) => {
  const { solution, shown, write, clueAt } = await startSkyscrapers(page);
  await expect(page.locator('.tower-clue')).toHaveCount(shown.length);
  for (const [cell, height] of solution.entries()) {
    await write(cell, height);
    await expect(page.locator('.conflict-cell, .tower-clue-wrong')).toHaveCount(0);
  }
  await expect(page.getByText(/^Solved/)).toBeVisible();
  for (const clue of shown) await expect(clueAt(clue)).toHaveClass('tower-clue-used');
});

test('marks clues without letting go of the cell, and keeps them', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Record my solves').click();
  const { shown, tap, key, clueAt, tapClue } = await startSkyscrapers(page);
  const [first, second] = shown as [number, number];
  await tap(7);
  await tapClue(first);
  await tapClue(second);
  await expect(clueAt(first)).toHaveClass('tower-clue-used');
  await expect(clueAt(second)).toHaveClass('tower-clue-used');
  await expect(page.locator('.cell-selected[data-tint="7"]')).toHaveCount(1);
  await tapClue(first);
  await expect(clueAt(first)).toHaveClass('tower-clue');
  await key('Undo').tap();
  await expect(clueAt(first)).toHaveClass('tower-clue-used');

  await key('Pause').tap();
  await key('Continue').tap();
  await expect(page.locator('.tower-clue-used')).toHaveCount(2);

  await expect.poll(async () => (await savedGame(page)).position).toBe(2);
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.getByRole('button', { name: /^Skyscrapers/ }).tap();
  await expect(page.locator('.tower-clue-used')).toHaveCount(2);
  await page.reload();
  await expect(page.locator('.tower-clue-used')).toHaveCount(2);

  await key('Clear').tap();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).tap();
  await expect(page.locator('.tower-clue-used')).toHaveCount(0);
});

test('drops a touch that slides off a clue', async ({ page }) => {
  const { shown, clueAt } = await startSkyscrapers(page);
  const [clue] = shown as [number];
  const square = (await page.locator(`[data-clue="${clue}"] rect`).boundingBox())!;
  await page.mouse.move(square.x + square.width / 2, square.y + square.height / 2);
  await page.mouse.down();
  await page.mouse.move(200, 400);
  await page.mouse.up();
  await expect(clueAt(clue)).toHaveClass('tower-clue');
  await expect(page.locator('.cell-selected')).toHaveCount(0);
});

test('shows a wrong clue and equal heights at once', async ({ page }) => {
  const { size, clues, shown, write, key, clueAt } = await startSkyscrapers(page);
  // The tallest building in front of a clue can only be right for a 1.
  const clue = shown.find((each) => clues[each]! > 1)!;
  const line = Math.floor(clue / 2);
  const far = clue % 2 === 0 ? 0 : size - 1;
  const cellAt = (place: number) =>
    line < size ? line * size + place : place * size + (line - size);
  await write(cellAt(far), size);
  await expect(clueAt(clue)).toHaveClass('tower-clue-wrong');
  await expect(page.locator('.conflict-cell')).toHaveCount(0);
  await key('Undo').tap();
  await expect(clueAt(clue)).toHaveClass('tower-clue');

  await write(cellAt(1), 2);
  await write(cellAt(2), 2);
  await expect(page.locator('.conflict-cell')).toHaveCount(2);
});

for (const board of ['5×5', '6×6', '7×7', '8×8']) {
  test(`fits on the screen without scrolling at ${board}`, async ({ page }) => {
    await page.goto('/#/settings');
    await page.getByText('Record my solves').click();
    await startSkyscrapers(page, board);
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
}
