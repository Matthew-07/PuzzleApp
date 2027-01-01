import { expect, test, type Page } from '@playwright/test';

test('loads, then reopens offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Puzzles' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: /Parks/ })).toBeVisible();
});

/** Reads a saved value. Saving is asynchronous, so poll this before reloading. */
function stored<T>(page: Page, key: string): Promise<T | undefined> {
  return page.evaluate(
    (name) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('puzzles');
        open.onsuccess = () => {
          const request = open.result.transaction('kv').objectStore('kv').get(name);
          request.onsuccess = () => resolve(request.result);
        };
      }),
    key,
  ) as Promise<T | undefined>;
}

test('remembers the theme', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Dark', { exact: true }).click();
  // The save is asynchronous; reloading before it commits would lose it.
  await expect.poll(() => stored<{ theme: string }>(page, 'settings')).toMatchObject({ theme: 'dark' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

interface SavedGame {
  puzzle: { size: number; solution: number[] };
  position: number;
}

/** Starts a Parks game and returns it with a way to find the middle of each cell. */
async function startParks(page: Page, difficulty = 'Easy') {
  await page.goto('/');
  await page.getByRole('button', { name: /Parks/ }).click();
  await page.getByText(difficulty, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = (await stored<SavedGame>(page, 'game:parks'))!;
  const box = (await page.locator('.board-input').boundingBox())!;
  const unit = box.width / puzzle.size;
  const centre = (cell: number) => ({
    x: box.x + unit * ((cell % puzzle.size) + 0.5),
    y: box.y + unit * (Math.floor(cell / puzzle.size) + 0.5),
  });
  const tap = async (cell: number) => page.touchscreen.tap(centre(cell).x, centre(cell).y);
  return { puzzle, centre, tap };
}

test('starts a puzzle of the chosen level, and then another one', async ({ page }) => {
  await page.goto('/#/new/parks');
  await page.getByText('Two', { exact: true }).click();
  await expect(page.getByText('Easy', { exact: true })).toHaveCount(0);
  await page.getByText('Extreme', { exact: true }).click();
  // One piece per row has no Extreme, so this takes the closest there is.
  await page.getByText('One', { exact: true }).click();
  await expect(page.getByLabel('Expert')).toBeChecked();
  await page.getByText('9×9', { exact: true }).click();

  const start = async () => {
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.locator('.board-input')).toBeVisible();
    return (await stored<{ seed: string; variantId: string }>(page, 'game:parks'))!;
  };
  const first = await start();
  expect(first.variantId).toBe('k1-expert-9');
  await page.goto('/#/new/parks');
  await expect(page.getByLabel('Expert')).toBeChecked();
  const second = await start();
  expect(second.variantId).toBe(first.variantId);
  expect(second.seed).not.toBe(first.seed);
});

const savedPosition = async (page: Page) =>
  (await stored<SavedGame>(page, 'game:parks'))?.position;

test('a drag is one move, which undo and redo treat as a whole', async ({ page }) => {
  const { centre } = await startParks(page);
  const crosses = page.locator('.mark-flower');
  await page.mouse.move(centre(0).x, centre(0).y);
  await page.mouse.down();
  await page.mouse.move(centre(4).x, centre(4).y); // One jump, as in a fast swipe.
  await expect(crosses).toHaveCount(5);
  await page.mouse.up();

  await page.mouse.click(centre(0).x, centre(0).y);
  await expect(page.locator('.mark-piece')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses).toHaveCount(5);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(crosses).toHaveCount(5);

  const clear = page.getByRole('button', { name: 'Clear' });
  await clear.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(crosses).toHaveCount(5);
  await clear.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
  await expect(crosses).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses).toHaveCount(5);
});

test('a game survives closing the app, offline', async ({ page, context }) => {
  const { tap } = await startParks(page);
  await tap(3);
  await expect.poll(() => savedPosition(page)).toBe(1);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator('.mark-flower')).toHaveCount(1);

  await context.setOffline(true);
  await page.goto('/');
  await page.reload();
  await page.getByRole('button', { name: /Continue/ }).click();
  await expect(page.locator('.mark-flower')).toHaveCount(1);

  // Making another puzzle needs the worker, which has to work offline too.
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'New Parks game' }).click();
  await expect(page.getByText('Your game in progress moves to the history.')).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(page.locator('.mark-flower')).toHaveCount(0);
});

test('outlines cells, also separate ones, and undoes and removes that', async ({ page }) => {
  const { centre, tap } = await startParks(page);
  const outlines = page.locator('.outline');
  const drag = async (from: number, to: number) => {
    await page.mouse.move(centre(from).x, centre(from).y);
    await page.mouse.down();
    await page.mouse.move(centre(to).x, centre(to).y);
    await page.mouse.up();
  };
  const cellsOf = async () => {
    const { moves, position } = (await stored<{ moves: { cells: number[] }[]; position: number }>(page, 'game:parks'))!;
    return moves[position - 1]?.cells;
  };

  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await expect(page.getByText('exactly one tree')).toBeVisible();
  await drag(0, 1);
  await expect(outlines).toHaveCount(1);
  await expect(page.locator('.mark-flower')).toHaveCount(0);
  await tap(3);
  await expect.poll(cellsOf).toEqual([0, 1, 3]);
  await expect(page.locator('.outline-connection')).not.toHaveAttribute('d', '');

  await drag(12, 13);
  await expect(outlines).toHaveCount(2);
  // A mistake still shows as selected, with only a light fill.
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(outlines.last()).toHaveCSS('fill-opacity', '0.16');
  await page.getByRole('button', { name: 'Remove outline' }).click();
  await expect(outlines).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(outlines).toHaveCount(2);

  // With the tool off, taps make marks again. A crossed-out cell leaves its outline.
  const before = await outlines.first().getAttribute('d');
  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await tap(1);
  await expect(page.locator('.mark-flower')).toHaveCount(1);
  await expect(outlines.first()).not.toHaveAttribute('d', before!);

  await expect.poll(() => savedPosition(page)).toBe(4);
  await page.reload();
  await expect(outlines).toHaveCount(2);
});

test('check points out mistakes only when asked', async ({ page }) => {
  const { puzzle, tap } = await startParks(page);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('No mistakes so far')).toBeVisible();

  await tap(puzzle.solution[0]!);
  await expect(page.getByText('No mistakes so far')).toBeHidden();
  await expect(page.locator('.mark-wrong')).toHaveCount(0);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(page.locator('.mark-wrong')).toHaveCount(1);
});

test('solving a puzzle finishes it and explains the steps', async ({ page }) => {
  const { puzzle, tap } = await startParks(page, 'Hard');
  for (const cell of puzzle.solution) {
    await tap(cell);
    await tap(cell);
  }
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();

  await page.getByRole('button', { name: 'See the steps' }).click();
  await expect(page.getByText(/^1 of \d+: /)).toBeVisible();
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByText(/^2 of \d+: /)).toBeVisible();

  // The puzzle's own difficulty follows once it has been worked out.
  await expect(page.locator('.footnote').first()).toHaveText(/^Difficulty \d\.\d/);

  // Choosing a step of the score goes to its page in the easiest route.
  await page.getByText('How the easiest route adds up').click();
  await page.getByRole('button', { name: /^\d+: / }).first().click();
  await expect(page.getByLabel('Easiest')).toBeChecked();
  await expect(page.getByText(/^\d+ of \d+: /)).toBeVisible();
  await expect(page.locator('.mark-new').first()).toBeVisible();

  // The last step has to end with the whole solution on the board.
  const next = page.getByRole('button', { name: 'Next step' });
  while (await next.isEnabled()) await next.click();
  await expect(page.getByText('That completes the puzzle.')).toBeVisible();
  await expect(page.locator('.mark-piece')).toHaveCount(puzzle.solution.length);

  // Putting the position before the last step on the board, and coming back to that step.
  const heading = (await page.getByText(/^\d+ of \d+: /).textContent())!;
  const given = await page.locator('.mark-piece:not(.mark-next):not(.mark-new)').count();
  await page.getByRole('button', { name: 'Play from before this step' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(page.locator('.mark-piece')).toHaveCount(given);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByText('Show solving steps').click();
  await expect(page.getByText(heading)).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.board-input')).toBeVisible();

  // Finishing it from there, and then starting the same puzzle from an empty board.
  const { puzzle: same, setup } = (await stored<{
    puzzle: { solution: number[] };
    setup: { cells: number[]; mark: string }[];
  }>(page, 'game:parks'))!;
  expect(same).toEqual(puzzle);
  const placed = setup.filter(({ mark }) => mark === 'piece').flatMap(({ cells }) => cells);
  for (const cell of puzzle.solution.filter((cell) => !placed.includes(cell))) {
    await tap(cell);
    await tap(cell);
  }
  await page.getByText('Play it again').click();
  await expect(page.locator('.mark-piece')).toHaveCount(0);
  for (const cell of puzzle.solution) {
    await tap(cell);
    await tap(cell);
  }

  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await expect(page.locator('.mark-piece')).toHaveCount(0);
});

test('automatic crosses follow the pieces', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Automatic marks').click();
  await expect.poll(() => stored(page, 'settings')).toMatchObject({ autoCross: true });
  const { tap } = await startParks(page);
  await tap(0);
  await expect(page.locator('.mark-automatic')).toHaveCount(0);
  await tap(0);
  await expect(page.locator('.mark-automatic').first()).toBeVisible();
  // A tap on one does nothing.
  const count = await page.locator('.mark-automatic').count();
  await tap(1);
  await tap(1);
  await expect(page.locator('.mark-automatic')).toHaveCount(count);
  await expect(page.locator('.mark-piece')).toHaveCount(1);
  await tap(0);
  await expect(page.locator('.mark-automatic')).toHaveCount(0);
});

test('the board works from the keyboard', async ({ page }) => {
  await startParks(page);
  await page.locator('.board-keys').focus();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', ' ']) await page.keyboard.press(key);
  await expect(page.locator('.mark-flower')).toHaveCount(1);
  // The first key only shows the cursor in the corner.
  await expect(page.locator('.mark-flower')).toHaveAttribute('data-cell', '7');
});

test('a nonogram can be drawn, crossed out, checked and solved', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Nonograms/ }).click();
  await expect(page.getByText('Difficulty')).toHaveCount(0);
  await page.getByText('10×10', { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = (await stored<SavedGame>(page, 'game:nonograms'))!;
  const { size, solution } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const at = (row: number, column: number) =>
    [box.x + (box.width * (column + 0.5)) / size, box.y + (box.height * (row + 0.5)) / size] as const;
  const filled = page.locator('.mark-filled');
  const crosses = page.locator('.mark-cross');

  // It stays in the first row, although the mouse doesn't. Turning back keeps what it filled.
  await page.mouse.move(...at(0, 3));
  await page.mouse.down();
  await page.mouse.move(...at(0, 4));
  await page.mouse.move(...at(3, 6));
  await expect(filled).toHaveCount(4);
  await expect(page.locator('.stroke-length')).toHaveText('4');
  await page.mouse.move(...at(1, 1));
  await expect(page.locator('.stroke-length')).toHaveText('6');
  await page.mouse.up();
  await expect(filled).toHaveCount(6);
  await expect(page.locator('.stroke-length')).toHaveCount(0);

  // Crossing out leaves filled cells alone, unless it starts on one, which erases.
  const tool = page.getByRole('button', { name: 'Cross out' });
  await tool.click();
  await expect(page.getByRole('button', { name: 'Clear' })).toBeEnabled();
  await page.mouse.move(...at(0, 9));
  await page.mouse.down();
  await page.mouse.move(...at(0, 0));
  await page.mouse.up();
  await expect(crosses).toHaveCount(4);
  await expect(filled).toHaveCount(6);
  await page.mouse.click(...at(0, 1));
  await expect(filled).toHaveCount(5);
  await tool.click();

  for (let count = 0; count < 3; count++) await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.mark-filled, .mark-cross')).toHaveCount(0);

  // A second tap crosses out, and if it is quick, both are one step.
  const blank = Array.from({ length: size * size }, (_, cell) => cell).find((cell) => !solution.includes(cell))!;
  const tap = (cell: number) => page.touchscreen.tap(...at(Math.floor(cell / size), cell % size));
  const undo = page.getByRole('button', { name: 'Undo' });
  await tap(blank);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.mark-wrong')).toHaveCount(1);
  await undo.click();
  await expect(filled).toHaveCount(0);
  await tap(blank);
  // Without this, a slow computer may get the second tap before it has drawn the first.
  await expect(filled).toHaveCount(1);
  await tap(blank);
  await expect(crosses).toHaveCount(1);
  await undo.click();
  await expect(crosses).toHaveCount(0);
  await expect(undo).toBeDisabled();
  await page.getByRole('button', { name: 'Redo' }).click();

  // A drag changes the first cell like a tap, and spreads that: here from the cross it empties.
  const row = Math.floor(blank / size);
  await page.mouse.move(...at(row, blank % size));
  await page.mouse.down();
  await page.mouse.move(...at(row, 0));
  await page.mouse.up();
  await expect(crosses).toHaveCount(0);
  await undo.click();
  await expect(crosses).toHaveCount(1);
  await undo.click();
  // Right after a tap that filled the cell, it draws crosses, and both are one step.
  await tap(blank);
  await page.mouse.move(...at(row, blank % size));
  await page.mouse.down();
  await page.mouse.move(...at(row, 0));
  await page.mouse.move(...at(row, size - 1));
  await page.mouse.up();
  await expect(crosses).toHaveCount(size);
  await expect(filled).toHaveCount(0);
  await undo.click();
  await expect(crosses).toHaveCount(0);
  await expect(undo).toBeDisabled();
  await tap(blank);
  await tap(blank);

  await expect
    .poll(async () => (await stored<SavedGame>(page, 'game:nonograms'))?.position)
    .toBe(1);
  await page.reload();
  await expect(page.locator('.board-input')).toBeVisible();
  for (const cell of solution) await tap(cell);
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();
  await expect(page.locator('.clue text:not(.clue-settled)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'See the steps' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(filled).toHaveCount(0);
});

test('islands can be drawn, crossed out, checked and solved', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Shimaguni')).toBeVisible();
  await page.getByRole('button', { name: /Islands/ }).click();
  await page.getByText('8×8', { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = (await stored<SavedGame & { puzzle: { areas: number[]; numbers: (number | null)[] } }>(page, 'game:islands'))!;
  const { size, solution, areas, numbers } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const at = (cell: number) =>
    [
      box.x + (box.width * ((cell % size) + 0.5)) / size,
      box.y + (box.height * (Math.floor(cell / size) + 0.5)) / size,
    ] as const;
  const filled = page.locator('.mark-filled');
  const crosses = page.locator('.mark-sea');
  const drag = async (...cells: number[]) => {
    await page.mouse.move(...at(cells[0]!));
    await page.mouse.down();
    for (const cell of cells.slice(1)) await page.mouse.move(...at(cell));
    await page.mouse.up();
  };

  const tap = (cell: number) => page.touchscreen.tap(...at(cell));

  // Along the top and down the right side: only the area it started in is filled.
  const path = [0, 7, 63];
  const passed = areas.flatMap((_, cell) => (cell < size || cell % size === size - 1 ? [cell] : []));
  await drag(...path);
  await expect(filled).toHaveCount(passed.filter((cell) => areas[cell] === areas[0]).length);
  await page.getByRole('button', { name: 'Undo' }).click();
  await tap(0);
  await drag(...path);
  await expect(crosses).toHaveCount(passed.length);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(crosses).toHaveCount(0);

  // Holding a cell opens the sizes of its area, and leaves the cell as it was.
  const open = numbers.indexOf(null);
  const other = numbers.lastIndexOf(null);
  const right = solution.filter((cell) => areas[cell] === open).length;
  const sizes = page.getByRole('group', { name: 'Possible sizes of this island' });
  const hold = async () => {
    await page.mouse.move(...at(areas.lastIndexOf(open)));
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    await expect(filled).toHaveCount(0);
  };
  await hold();
  await expect(sizes).toBeVisible();
  // The numbers of the areas around it are circled.
  const beside = new Set(
    areas.flatMap((area, cell) => {
      const next = [cell % size < size - 1 ? cell + 1 : cell, cell + size].map((each) => areas[each] ?? area);
      return next.flatMap((other) =>
        other === area ? [] : area === open ? [other] : other === open ? [area] : [],
      );
    }),
  );
  const given = [...beside].filter((area) => numbers[area] !== null);
  await expect(page.locator('.area-number-circled')).toHaveCount(given.length);
  // Holding it again closes them, and so does touching an empty part of the screen.
  await hold();
  await expect(sizes).toBeHidden();
  await hold();
  await page.getByRole('heading', { name: 'Islands' }).click();
  await expect(sizes).toBeHidden();
  await expect(filled).toHaveCount(0);
  // The buttons below are hidden meanwhile, and a touch where they were doesn't press them.
  const steps = page.getByRole('button', { name: 'Show solving steps' });
  const place = (await steps.boundingBox())!;
  await hold();
  await expect(steps).toBeHidden();
  await page.mouse.click(place.x + place.width / 2, place.y + place.height - 2);
  await expect(sizes).toBeHidden();
  await expect(steps).toBeVisible();
  // Between two numbers it stays open, but not in the empty space below them.
  await hold();
  const row = (await sizes.boundingBox())!;
  const first = (await sizes.getByRole('button').first().boundingBox())!;
  await page.mouse.click(first.x + first.width + 2, first.y + 20);
  await expect(sizes).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.mouse.click(row.x + row.width / 2, row.y + row.height + 5);
  await expect(sizes).toBeHidden();
  await hold();
  const wrongSize = right === 1 ? 2 : 1;
  await sizes.getByRole('button', { name: String(wrongSize), exact: true }).click();
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(sizes).toBeHidden();
  await expect(page.locator('.area-number-wrong')).toHaveCount(1);
  // With the button on, a tap is enough.
  const tool = page.getByRole('button', { name: 'Sizes' });
  await tool.click();
  await tap(areas.indexOf(open));
  await sizes.getByRole('button', { name: String(right), exact: true }).click();
  await expect(page.locator('.area-number-noted')).toHaveText([wrongSize, right].sort((a, b) => a - b).join(' '));
  await sizes.getByRole('button', { name: String(wrongSize), exact: true }).click();
  await expect(page.locator('.area-number-noted')).toHaveText(String(right));
  await tap(areas.indexOf(other));
  await expect(filled).toHaveCount(0);
  await tool.click();
  await expect(sizes).toBeHidden();

  const blank = areas.findIndex((_, cell) => !solution.includes(cell));
  await tap(blank);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.mark-wrong')).toHaveCount(1);
  await tap(blank);
  // An area without a number gets one when nothing in it is left open.
  const cells = areas.flatMap((area, cell) => (area === other ? [cell] : []));
  const island = cells.filter((cell) => solution.includes(cell));
  for (const cell of island) await tap(cell);
  for (const cell of cells) {
    // That one is crossed out already.
    if (island.includes(cell) || cell === blank) continue;
    await tap(cell);
    await expect(filled).toHaveCount(island.length + 1);
    await tap(cell);
  }
  await expect(page.locator('.area-number-noted')).toHaveText(
    (open === other ? [right] : [right, island.length]).map(String),
  );
  for (const cell of solution) if (!island.includes(cell)) await tap(cell);
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();
  await expect(page.locator('.area-number:not(.area-number-finished)')).toHaveCount(0);
  // The rest turns into sea, although automatic crosses are off.
  await expect(crosses).toHaveCount(areas.length - solution.length);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(filled).toHaveCount(0);
});

test('other names slide past only if they do not fit, once the page is still', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const line = page.locator('[data-puzzle=parks] .passing-line');
  const moving = () => line.evaluate((element) => element.firstElementChild!.getAnimations().length);
  await expect(line).toBeVisible();
  expect(await moving()).toBe(0);
  await expect.poll(moving).toBe(1);
  await page.locator('.content').evaluate((element) => element.dispatchEvent(new Event('scroll')));
  expect(await moving()).toBe(0);
  const short = page.locator('[data-puzzle=islands] .passing-line');
  expect(await short.evaluate((element) => element.firstElementChild!.getAnimations().length)).toBe(0);
});

test('two fingers zoom a large nonogram without drawing on it', async ({ page }) => {
  await page.goto('/#/new/nonograms');
  await page.getByText('12×12', { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const box = (await page.locator('.board-input').boundingBox())!;
  const point = (x: number, y: number, id: number) => ({
    x: box.x + box.width * x,
    y: box.y + box.height * y,
    id,
  });
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  const paper = page.locator('.board-grid');
  const widthOf = async () => (await paper.boundingBox())!.width;
  const before = await widthOf();

  await touch('touchStart', point(0.45, 0.5, 1));
  await expect(page.locator('.mark-filled')).toHaveCount(1);
  await touch('touchStart', point(0.45, 0.5, 1), point(0.55, 0.5, 2));
  await touch('touchMove', point(0.4, 0.5, 1), point(0.6, 0.5, 2));
  await touch('touchMove', point(0.375, 0.5, 1), point(0.625, 0.5, 2));
  // The finger that is left doesn't draw either.
  await touch('touchEnd', point(0.375, 0.5, 1));
  await touch('touchMove', point(0.2, 0.5, 1));
  await touch('touchEnd');
  await expect(page.locator('.mark-filled')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  expect((await widthOf()) / before).toBeCloseTo(2.5, 1);

  // A tap fills the cell under the finger, and the clues have moved along.
  const at = point(0.85, 0.15, 3);
  await page.touchscreen.tap(at.x, at.y);
  const cell = (await page.locator('.mark-filled').boundingBox())!;
  expect(at.x).toBeGreaterThan(cell.x);
  expect(at.x).toBeLessThan(cell.x + cell.width);
  expect(at.y).toBeGreaterThan(cell.y);
  expect(at.y).toBeLessThan(cell.y + cell.height);
  // It shows 4.8 by 4.8 cells in the middle, from 3.6 on, so this is row 4 and column 7.
  await expect(page.locator('.mark-filled')).toHaveAttribute('data-cell', String(4 * 12 + 7));
});

test('hard islands can be chosen, and the choice is kept', async ({ page }) => {
  await page.goto('/#/new/islands');
  await expect(page.getByLabel('Medium')).toBeChecked();
  await page.getByText('Hard', { exact: true }).click();
  await page.getByText('10×10', { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/^hard-10x10 · /)).toBeVisible();
  await page.goto('/#/new/islands');
  await expect(page.getByLabel('Hard')).toBeChecked();
  await expect(page.getByLabel('10×10')).toBeChecked();
});

test('two fingers zoom large islands and leave the sizes open', async ({ page }) => {
  await page.goto('/#/new/islands');
  await page.getByText('Play from a seed').click();
  await page.getByLabel('Seed').fill('12x12 · k7f-4xp · v4');
  await page.getByLabel('Seed').press('Enter');
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = (await stored<SavedGame & { puzzle: { areas: number[]; numbers: (number | null)[] } }>(page, 'game:islands'))!;
  const { size, areas, numbers } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  const point = (x: number, y: number, id: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id });
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: object[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  const widthOf = async () => (await page.locator('.board-grid').boundingBox())!.width;
  const before = await widthOf();

  // Open the sizes of an area.
  const cell = areas.indexOf(numbers.indexOf(null));
  const middle = [((cell % size) + 0.5) / size, (Math.floor(cell / size) + 0.5) / size] as const;
  await touch('touchStart', point(...middle, 1));
  await page.waitForTimeout(700);
  await touch('touchEnd');
  const sizes = page.getByRole('group', { name: 'Possible sizes of this island' });
  await expect(sizes).toBeVisible();

  await touch('touchStart', point(0.45, 0.5, 1));
  await touch('touchStart', point(0.45, 0.5, 1), point(0.55, 0.5, 2));
  await touch('touchMove', point(0.4, 0.5, 1), point(0.6, 0.5, 2));
  await touch('touchMove', point(0.375, 0.5, 1), point(0.625, 0.5, 2));
  await touch('touchEnd');
  await expect(sizes).toBeVisible();
  await expect(page.locator('.mark-filled')).toHaveCount(0);
  expect((await widthOf()) / before).toBeCloseTo(2.5, 1);

  // A tap fills the cell under the finger, and closes the sizes.
  const at = point(0.85, 0.15, 3);
  await page.touchscreen.tap(at.x, at.y);
  await expect(sizes).toBeHidden();
  // It shows 4.8 by 4.8 cells in the middle, from 3.6 on, so this is row 4 and column 7.
  await expect(page.locator('.mark-filled')).toHaveAttribute('data-cell', String(4 * 12 + 7));
});

interface SavedBridges {
  puzzle: {
    size: number;
    islands: { cell: number; number: number }[];
    links: { from: number; to: number }[];
    solution: number[];
  };
  position: number;
}

/** Starts a Bridges game and returns it with a way to find places on the board. */
async function startBridges(page: Page, board = '7×7') {
  await page.goto('/#/new/bridges');
  await page.getByText(board, { exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  const { puzzle } = (await stored<SavedBridges>(page, 'game:bridges'))!;
  const { size, links } = puzzle;
  const box = (await page.locator('.board-input').boundingBox())!;
  /** A place on a link, from 0 at its first island to 1 at the other. */
  const along = (link: number, part: number) => {
    const { from, to } = links[link]!;
    const between = (a: number, b: number) => a + (b - a) * part + 0.5;
    return [
      box.x + (box.width * between(from % size, to % size)) / size,
      box.y + (box.height * between(Math.floor(from / size), Math.floor(to / size))) / size,
    ] as const;
  };
  const drag = async (link: number) => {
    await page.mouse.move(...along(link, 0));
    await page.mouse.down();
    await page.mouse.move(...along(link, 0.6));
    await page.mouse.up();
  };
  const bridge = (link: number) => page.locator(`[data-link="${link}"]`);
  return { puzzle, along, drag, bridge };
}

test('bridges are built by dragging and tapping, checked and solved', async ({ page }) => {
  const { puzzle, along, drag, bridge } = await startBridges(page);
  const { islands, links, solution } = puzzle;
  const built = page.locator('.bridge');
  const double = solution.indexOf(2);

  // It shows while dragging, but is only built at the end.
  await page.mouse.move(...along(double, 0));
  await page.mouse.down();
  await expect(page.locator('.route').first()).toBeAttached();
  await page.mouse.move(...along(double, 0.6));
  await expect(bridge(double)).toHaveClass(/bridge-coming/);
  await page.mouse.move(...along(double, 0));
  await expect(built).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

  await drag(double);
  await expect(bridge(double)).toHaveAttribute('data-bridges', '1');
  await page.touchscreen.tap(...along(double, 0.5));
  await expect(bridge(double)).toHaveAttribute('data-bridges', '2');
  await page.touchscreen.tap(...along(double, 0.5));
  await expect(built).toHaveCount(0);
  for (let count = 0; count < 3; count++) await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('No mistakes so far')).toBeVisible();
  // A link that can have more bridges than it should. Otherwise counting would be enough.
  const isOne = (cell: number) => islands.some((each) => each.cell === cell && each.number === 1);
  const wrong = links.findIndex(
    ({ from, to }, link) => solution[link]! < (isOne(from) || isOne(to) ? 1 : 2),
  );
  for (let count = 0; count <= solution[wrong]!; count++) await drag(wrong);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('1 mistake marked')).toBeVisible();
  await expect(bridge(wrong)).toHaveClass(/mark-wrong/);
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
  await expect(built).toHaveCount(0);

  await expect
    .poll(async () => (await stored<SavedBridges>(page, 'game:bridges'))?.position)
    .toBe(solution[wrong]! + 2);
  await page.reload();
  await expect(page.locator('.board-input')).toBeVisible();
  for (const link of links.keys()) {
    for (let count = 0; count < solution[link]!; count++) await drag(link);
  }
  await expect(page.getByText(/Solved in \d+:\d\d/)).toBeVisible();
  await expect(page.locator('.island:not(.island-complete)')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'See the steps' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(built).toHaveCount(0);
});

test('a bridge in the way of another is pointed out for a moment', async ({ page }) => {
  // Every large board has gaps that cross.
  const { puzzle, drag, bridge } = await startBridges(page, '11×11');
  const { size, links } = puzzle;
  const place = (cell: number) => ({ row: Math.floor(cell / size), column: cell % size });
  const crossing = links.flatMap((across, a) =>
    links.flatMap((down, b) => {
      const [left, right] = [place(across.from), place(across.to)];
      const [top, bottom] = [place(down.from), place(down.to)];
      const isCrossing =
        left.column < top.column &&
        top.column < right.column &&
        top.row < left.row &&
        left.row < bottom.row;
      return isCrossing ? [[a, b] as const] : [];
    }),
  );
  const [across, down] = crossing[0]!;
  await drag(across);
  await drag(down);
  await expect(bridge(across)).toHaveClass(/bridge-in-the-way/);
  await expect(bridge(down)).toHaveCount(0);
  await expect(bridge(across)).not.toHaveClass(/bridge-in-the-way/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('bridges can be built from the keyboard', async ({ page }) => {
  const { puzzle } = await startBridges(page);
  const { size, links } = puzzle;
  const { from, to } = links[0]!;
  const isAcross = to - from < size;
  await page.locator('.board-keys').focus();
  // The first key only shows the cursor in the corner.
  await page.keyboard.press('ArrowRight');
  for (let row = 0; row < Math.floor(from / size); row++) await page.keyboard.press('ArrowDown');
  for (let column = 0; column < from % size; column++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press(' ');
  await expect(page.locator('.island-picked')).toHaveAttribute('data-cell', String(from));
  await page.keyboard.press(isAcross ? 'ArrowRight' : 'ArrowDown');
  await expect(page.locator('.bridge')).toHaveAttribute('data-link', '0');
  await page.keyboard.press('Escape');
  await expect(page.locator('.island-picked')).toHaveCount(0);

  // Let go, the arrows move the cursor again. In the gap, space takes the bridge further.
  await page.keyboard.press(isAcross ? 'ArrowRight' : 'ArrowDown');
  const before = await page.locator('.bridge').getAttribute('data-bridges');
  await page.keyboard.press(' ');
  await expect(page.locator(`.bridge[data-bridges="${before}"]`)).toHaveCount(0);
});

test('nothing zooms, and the board does not scroll', async ({ page }) => {
  await startParks(page);
  await expect(page.locator('.board-surface')).toHaveCSS('touch-action', 'none');
  await expect(page.locator('.header')).toHaveCSS('touch-action', 'pan-x pan-y');
  const pinchCancelled = await page.evaluate(
    () => !document.body.dispatchEvent(new Event('gesturestart', { bubbles: true, cancelable: true })),
  );
  expect(pinchCancelled).toBe(true);
});

test('a test puzzle can be found by its hardest step', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Parks/ }).click();
  await page.getByRole('button', { name: 'Test puzzles' }).click();
  await page.getByLabel('Board').selectOption('hard-9-k1');
  await page.getByLabel('Hardest step').selectOption('Squares');
  const samples = page.locator('.samples button');
  await expect(samples.first()).toContainText('Hardest: squares');

  const seed = await samples.first().locator('strong').textContent();
  await page.getByLabel(/Hide scores/).check();
  await expect(page.getByText(/Hardest: /)).toHaveCount(0);
  await samples.filter({ hasText: seed! }).click();

  await expect(page.locator('.board-input')).toBeVisible();
  const game = (await stored<{ seed: string; variantId: string }>(page, 'game:parks'))!;
  expect(game).toMatchObject({ seed, variantId: 'hard-9-k1' });
});

test('a solve is recorded only when asked, with answers, and can be sent', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByLabel(/Record my solves/).check();
  await expect
    .poll(() => stored<{ recordSolves: boolean }>(page, 'settings'))
    .toMatchObject({ recordSolves: true });
  const { puzzle, tap } = await startParks(page);

  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('.board-input')).toBeHidden();
  await page.getByRole('button', { name: 'Continue' }).click();
  for (const cell of puzzle.solution) {
    await tap(cell);
    await tap(cell);
  }
  // The time stays hidden until after the question that it could sway.
  await expect(page.locator('.finish-title')).toHaveText('Solved');
  // Nothing covers the finished board.
  const board = (await page.locator('svg.board').boundingBox())!;
  const finish = (await page.locator('.footer').boundingBox())!;
  expect(board.y + board.height).toBeLessThanOrEqual(finish.y);
  await page.locator('.finish').getByText('4', { exact: true }).click();
  await expect(page.locator('.finish-title')).toHaveText(/^Solved in \d/);
  await page.getByRole('button', { name: 'Add details' }).click();
  await page.getByText('A little').click();
  await expect(page.locator('.mark-new').first()).toBeVisible();
  await page.getByLabel('What did you spot?').fill('A small region');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByLabel('4', { exact: true })).toBeChecked();

  await page.goto('/#/recordings');
  await expect(page.getByText('1 solve on this device, 1 finished.')).toBeVisible();
  let sent: { solves: { events: { type: string; [key: string]: unknown }[] }[] } | undefined;
  await page.route('https://laptop.example/solves', async (route) => {
    if (sent) return route.abort();
    sent = route.request().postDataJSON();
    await route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.getByLabel('Send to your computer').fill('laptop.example');
  await page.getByRole('button', { name: 'Send 1 solve not sent yet' }).click();
  await expect(page.getByText('Sent 1 solve.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send 0 solves not sent yet' })).toBeDisabled();

  const { events } = sent!.solves[0]!;
  const types = events.map(({ type }) => type);
  const taps = puzzle.solution.length * 2;
  expect(types.slice(0, 4)).toEqual(['open', 'settings', 'pause', 'resume']);
  expect(types.slice(4, 4 + taps * 3)).toEqual(
    Array.from({ length: taps }, () => ['down', 'up', 'move']).flat(),
  );
  expect(types[4 + taps * 3]).toBe('solved');
  const answers = events.filter(({ type }) => type === 'answer').map(({ answer }) => answer);
  expect(answers).toEqual([4, 'some', 'A small region']);
});

test('a puzzle can be played from the line below another board', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/new/nonograms');
  await page.getByText('Play from a seed').click();
  await expect(page.getByLabel('Seed')).toBeFocused();
  await page.getByLabel('Seed').fill('8x8 · k7f-4xp · v99');
  await page.getByLabel('Seed').press('Enter');
  await expect(page.getByText('This puzzle is from another version of the app.')).toBeVisible();
  await page.getByLabel('Seed').fill('10x10 · k7f-4xp · v1');
  await page.getByLabel('Seed').press('Enter');

  const code = page.locator('.code');
  await expect(code).toHaveText('10x10 · k7f-4xp · v1');
  await code.click();
  await expect(code).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('10x10 · k7f-4xp · v1');
  await expect(code).toHaveText('10x10 · k7f-4xp · v1');
});

test('the history shows past games with their steps, and goes on with them', async ({ page }) => {
  const { puzzle, tap } = await startParks(page);
  for (const cell of puzzle.solution) {
    await tap(cell);
    await tap(cell);
  }
  // Replaced by one that is left unfinished, and that by one that nothing is done in.
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await tap(0);
  await expect(page.locator('.mark-flower')).toHaveCount(1);
  const unfinished = await page.locator('.code').textContent();
  await page.goto('/#/new/parks');
  await expect(page.getByText('Your game in progress moves to the history.')).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.board-input')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  const rows = page.locator('.samples button');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(/Parks Easy 6×6, one per row\s*Not finished, \d:\d\d so far/);
  await expect(rows.nth(1)).toContainText(/Solved in \d:\d\d · difficulty \d\.\d/);

  // The solved one: its board, its steps, and back again.
  await rows.nth(1).click();
  await expect(page.locator('.mark-piece')).toHaveCount(puzzle.solution.length);
  await page.getByRole('button', { name: 'See the steps' }).click();
  await expect(page.getByText(/^1 of \d+: /)).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Back' }).click();

  await rows.nth(0).click();
  await expect(page.locator('.code')).toHaveText(unfinished!);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await expect(page.locator('.code')).toHaveText(unfinished!);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('In progress');

  // Trying something from a step of a past game.
  await rows.nth(1).click();
  const solved = await page.locator('.code').textContent();
  await page.getByRole('button', { name: 'See the steps' }).click();
  await page.getByRole('button', { name: 'Play from before this step' }).click();
  await expect(page.locator('.board-input')).toBeVisible();
  await expect(page.locator('.code')).toHaveText(solved!);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});
