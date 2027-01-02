import type { Page } from '@playwright/test';

export const openMenu = (page: Page) => page.getByRole('button', { name: 'More', exact: true }).click();

/** Opens the menu of the play screen and chooses something from it. */
export async function choose(page: Page, name: string): Promise<void> {
  await openMenu(page);
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}
