import { expect, test } from '@playwright/test';
import { calendarDate, openUniversalTransaction, seedGuest } from './fixtures.js';

test.use({ hasTouch: true, isMobile: true });

const ledger = (page) => page.locator('.dn-financial-workspace .dn-transactions-results');
const confirmation = (page, message) => page.getByRole('status').filter({ hasText: message });
const cueIn = (row) => row.locator('[data-dn-transaction-save-cue]');
const makeExpense = (id, name, daysAgo) => ({
  id, name, date: calendarDate(-daysAgo), amount: 25, paymentMethod: 'Cash', category: 'Other',
});

async function enterExpense(dialog, title) {
  await dialog.getByRole('textbox', { name: 'Title *', exact: true }).fill(title);
  await dialog.getByRole('spinbutton').fill('89');
  await dialog.getByRole('radio', { name: 'Cash' }).check();
}

async function openEdit(page, row, title) {
  await row.focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('menu', { name: `Actions for ${title}` }).getByRole('menuitem', { name: 'Edit' }).press('Enter');
  return page.getByRole('dialog', { name: 'Edit Transaction' });
}

async function expectMovingCue(cue) {
  await expect.poll(() => cue.evaluate((node) => {
    const style = getComputedStyle(node);
    return node.getAnimations().some((animation) => animation.playState === 'running')
      && Number(style.opacity) > 0.4 && parseFloat(style.borderTopWidth) > 0;
  })).toBe(true);
}

test('saving from + on the dark mobile ledger briefly lights up just the new row', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await seedGuest(page, { theme: 'dark', moments: [], incomes: [], expenses: [makeExpense('earlier', 'Earlier expense', 1)] });
  await page.goto('/financials/transactions');
  const earlier = ledger(page).getByRole('listitem', { name: /^Earlier expense/ });
  await expect(earlier).toBeInViewport();

  await openUniversalTransaction(page);
  const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
  await enterExpense(dialog, 'Mobile lunch');
  await dialog.getByRole('button', { name: 'Add Transaction' }).tap();

  await expect(dialog).toHaveCount(0);
  const saved = ledger(page).getByRole('listitem', { name: /^Mobile lunch/ });
  await expect(saved).toBeInViewport();
  await expectMovingCue(cueIn(saved));
  await expect(cueIn(earlier)).toHaveCSS('opacity', '0');
  await expect(confirmation(page, 'Transaction added')).toBeVisible();
  await expect(page).toHaveURL(/\/financials\/transactions$/);
  expect(await ledger(page).evaluate((node) => node.scrollTop)).toBe(0);
  await expect(cueIn(saved)).toHaveCSS('opacity', '0');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dn_guest_expenses'))
    .find(({ name }) => name === 'Mobile lunch'))).toMatchObject({ amount: 89, paymentMethod: 'Cash' });
  expect(errors).toEqual([]);
});

test('editing the visible expense cues its kind-qualified row and returns focus without moving the list', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const expenses = Array.from({ length: 20 }, (_, index) => makeExpense(`expense-${index}`, `Expense ${index}`, index));
  expenses[8] = makeExpense('shared-ledger-id', 'Expense to edit', 8);
  const matchingIncome = { ...makeExpense('shared-ledger-id', 'Income with the same ID', 8), type: 'Other' };
  const errors = await seedGuest(page, { theme: 'light', moments: [], expenses, incomes: [matchingIncome] });
  await page.goto('/financials/transactions');
  const row = ledger(page).getByRole('listitem', { name: /^Expense to edit/ });
  const sibling = ledger(page).getByRole('listitem', { name: /^Income with the same ID/ });
  await row.scrollIntoViewIfNeeded();
  await expect(sibling).toBeInViewport();
  const before = await ledger(page).evaluate((node) => node.scrollTop);
  expect(before).toBeGreaterThan(0);

  const dialog = await openEdit(page, row, 'Expense to edit');
  await dialog.getByRole('radio', { name: 'Online' }).check();
  await dialog.getByRole('button', { name: 'Save Changes' }).click();

  await expect(dialog).toHaveCount(0);
  await expectMovingCue(cueIn(row));
  await expect(cueIn(sibling)).toHaveCSS('opacity', '0');
  await expect(row).toContainText('Online');
  await expect(sibling).toContainText('Cash');
  await expect(row).toBeFocused();
  await expect(confirmation(page, 'Transaction updated')).toBeVisible();
  expect(await ledger(page).evaluate((node) => node.scrollTop)).toBeCloseTo(before, 0);
  expect(errors).toEqual([]);
});

test('Reduce Motion shows a temporary static contour without animating the saved row', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await seedGuest(page, { theme: 'light', moments: [], incomes: [], expenses: [] });
  await page.goto('/financials/transactions?create=expense');
  const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
  await enterExpense(dialog, 'Still confirmation');
  await dialog.getByRole('button', { name: 'Add Transaction' }).tap();

  await expect(dialog).toHaveCount(0);
  const row = ledger(page).getByRole('listitem', { name: /^Still confirmation/ });
  const cue = cueIn(row);
  await expect(row).toBeInViewport();
  await expect(cue).toHaveCSS('opacity', '1');
  expect(await cue.evaluate((node) => ({
    animations: node.getAnimations().length, border: getComputedStyle(node).borderTopWidth,
  }))).toEqual({ animations: 0, border: '2px' });
  await expect(confirmation(page, 'Transaction added')).toBeVisible();
  await expect(cue).toHaveCSS('opacity', '0');
  expect(errors).toEqual([]);
});

test('a saved row below the mobile scrollport keeps your place and never replays on scroll', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const expenses = Array.from({ length: 24 }, (_, index) => makeExpense(`expense-${index}`, `Expense ${index}`, index));
  const errors = await seedGuest(page, { moments: [], expenses, incomes: [] });
  await page.goto('/financials/transactions');
  await ledger(page).getByRole('listitem', { name: /^Expense 9\./ }).scrollIntoViewIfNeeded();
  const before = await ledger(page).evaluate((node) => node.scrollTop);
  expect(before).toBeGreaterThan(0);

  await openUniversalTransaction(page);
  const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
  await enterExpense(dialog, 'Older receipt');
  await dialog.getByLabel('Date *', { exact: true }).fill(calendarDate(-90));
  await dialog.getByRole('button', { name: 'Add Transaction' }).tap();

  await expect(dialog).toHaveCount(0);
  await expect(confirmation(page, 'Transaction added')).toBeVisible();
  const saved = ledger(page).getByRole('listitem', { name: /^Older receipt/ });
  await expect(saved).toHaveCount(1);
  await expect(saved).not.toBeInViewport();
  await expect(cueIn(saved)).toHaveCSS('opacity', '0');
  expect(await ledger(page).evaluate((node) => node.scrollTop)).toBeCloseTo(before, 0);
  await saved.scrollIntoViewIfNeeded();
  await expect(saved).toBeInViewport({ ratio: 0.5 });
  expect(await cueIn(saved).evaluate((node) => node.getAnimations().length)).toBe(0);
  await expect(cueIn(saved)).toHaveCSS('opacity', '0');
  expect(errors).toEqual([]);
});

test('View from another screen still opens the ledger without replaying the save cue', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await seedGuest(page, { moments: [], incomes: [], expenses: [] });
  await page.goto('/events');
  await openUniversalTransaction(page);
  const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
  await enterExpense(dialog, 'Outside the ledger');
  await dialog.getByRole('button', { name: 'Add Transaction' }).tap();

  const toast = confirmation(page, 'Transaction added');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/events$/);
  await toast.getByRole('button', { name: 'View', exact: true }).tap();
  await expect(page).toHaveURL(/\/financials\/transactions$/);
  const saved = ledger(page).getByRole('listitem', { name: /^Outside the ledger/ });
  await expect(saved).toBeInViewport();
  expect(await cueIn(saved).evaluate((node) => node.getAnimations().length)).toBe(0);
  await expect(cueIn(saved)).toHaveCSS('opacity', '0');
  expect(errors).toEqual([]);
});
