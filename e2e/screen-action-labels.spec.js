import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { seedGuest } from './fixtures.js';

for (const [width, height, theme] of [[320, 690, 'light'], [1280, 900, 'dark']]) {
  const phone = width === 320;
  test.describe(`Action labels at ${width}px in ${theme}`, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone });

    test('Moment links and PDF preview controls follow their visible labels', async ({ page }) => {
      const errors = await seedGuest(page, { theme });
      await page.goto('/events/moment-one/story');
      const nav = page.getByRole('navigation', { name: /sections$/ });
      await expect(nav.getByRole('link', { name: phone ? 'Activities' : 'Activities 3', exact: true })).toBeVisible();
      const finance = nav.getByRole('link', { name: phone ? 'Finance' : 'Transactions', exact: true });
      const pdf = nav.getByRole('link', { name: phone ? 'PDF' : 'PDF Studio', exact: true });
      for (const link of [finance, pdf]) {
        await expect(link).toBeVisible();
        await expect(link).toHaveAccessibleName((await link.innerText()).trim());
      }
      await finance.click();
      await expect(finance).toHaveAttribute('aria-current', 'page');
      await expect(page).toHaveURL(/\/moment-one\/transactions$/);
      await pdf.press('Enter');
      await expect(pdf).toHaveAttribute('aria-current', 'page');

      const studio = page.getByRole('region', { name: 'PDF Studio', exact: true });
      const download = studio.getByRole('button', { name: 'Download PDF', exact: true });
      await expect(download).toBeEnabled({ timeout: 25000 });
      const pages = studio.getByRole('button', { name: 'Pages', exact: true });
      await expect(pages).toHaveAttribute('aria-expanded', 'false');
      await pages.press('Enter');
      const thumbnails = studio.getByRole('navigation', { name: 'PDF page thumbnails' });
      await expect(thumbnails).toBeVisible();
      await expect(pages).toHaveAttribute('aria-expanded', 'true');
      expect(await pages.evaluate(button =>
        document.getElementById(button.getAttribute('aria-controls'))?.contains(
          document.querySelector('.dn-pdf-page-thumbnails')))).toBe(true);
      await pages.press('Enter');
      await expect(thumbnails).toHaveCount(0);
      await expect(pages).toBeFocused();

      await studio.getByRole('button', { name: 'Zoom in PDF preview' }).click();
      const reset = studio.getByRole('button', { name: '125%, reset PDF preview zoom', exact: true });
      await expect(reset).toHaveText('125%');
      await expect(reset.locator('svg')).toBeVisible();
      await reset.press('Enter');
      await expect(studio.getByRole('button', { name: '100%, reset PDF preview zoom', exact: true })).toBeFocused();
      const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
      const bytes = await readFile(await file.path());
      expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
      expect(errors).toEqual([]);
    });

    test('the ledger announces the matching count and exports the same rows', async ({ page }) => {
      const errors = await seedGuest(page, { theme });
      await page.goto('/financials/transactions');
      const refine = page.getByRole('button', { name: 'Refine', exact: true });
      await expect(refine).toHaveAccessibleDescription('Filters and sort');
      await refine.click();
      const sheet = page.getByRole('dialog', { name: 'Transaction filters', exact: true });
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
      const search = page.getByRole('searchbox', { name: 'Search transactions' });
      const csv = page.getByRole('button', { name: 'Export CSV', exact: true });
      await search.fill('Room deposit');
      await expect(csv).toHaveAccessibleDescription('1 matching transaction in the current order.');
      const [file] = await Promise.all([page.waitForEvent('download'), csv.click()]);
      const text = await readFile(await file.path(), 'utf8');
      expect(text.trimEnd().split('\r\n')).toHaveLength(2);
      expect(text).toContain('Room deposit');
      expect(text).not.toContain('Trip fund');
      await search.fill('No matching record');
      await expect(csv).toHaveAccessibleDescription('0 matching transactions in the current order.');
      await expect(csv).toBeDisabled();
      expect(errors).toEqual([]);
    });
  });
}
