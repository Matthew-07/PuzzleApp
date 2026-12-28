import { expect, test } from '@playwright/test';

test('loads, then reopens offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Puzzles' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: /Parks/ })).toBeVisible();
});

function storedTheme(): Promise<string | undefined> {
  return new Promise((resolve) => {
    const open = indexedDB.open('puzzles');
    open.onsuccess = () => {
      const request = open.result.transaction('kv').objectStore('kv').get('settings');
      request.onsuccess = () => resolve((request.result as { theme?: string } | undefined)?.theme);
    };
  });
}

test('remembers the theme', async ({ page }) => {
  await page.goto('/#/settings');
  await page.getByText('Dark', { exact: true }).click();
  // The save is asynchronous; reloading before it commits would lose it.
  await expect.poll(() => page.evaluate(storedTheme)).toBe('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('drag marks cells and tap cycles them', async ({ page }) => {
  await page.goto('/#/play/parks');
  const box = (await page.locator('.board-input').boundingBox())!;
  const centre = (column: number) => box.x + (box.width / 10) * (column + 0.5);
  const y = box.y + box.height / 20;

  await page.mouse.move(centre(0), y);
  await page.mouse.down();
  await page.mouse.move(centre(4), y); // One jump, as in a fast swipe.
  await page.mouse.up();
  await expect(page.locator('.mark-cross')).toHaveCount(5);

  await page.mouse.click(centre(0), y);
  await expect(page.locator('.mark-piece')).toHaveCount(1);
});

test('touch taps work and cannot zoom the page', async ({ page }) => {
  await page.goto('/#/play/parks');
  const board = page.locator('.board-input');
  const box = (await board.boundingBox())!;
  const x = box.x + box.width / 20;
  const y = box.y + box.height / 20;

  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await expect(page.locator('.mark-piece')).toHaveCount(1);

  await expect(page.locator('.board-surface')).toHaveCSS('touch-action', 'none');
  await expect(page.locator('.header')).toHaveCSS('touch-action', 'pan-x pan-y');
  const pinchCancelled = await page.evaluate(
    () => !document.body.dispatchEvent(new Event('gesturestart', { bubbles: true, cancelable: true })),
  );
  expect(pinchCancelled).toBe(true);
});
