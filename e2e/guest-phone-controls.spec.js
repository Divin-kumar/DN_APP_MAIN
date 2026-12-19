import { expect, test } from '@playwright/test';

test('Guest Transaction fields fit with larger labels and Moment links use their phone names', { tag: '@guest-mobile' }, async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 739 });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await expect(page.locator('.dashboard-greeting')).toContainText('Viewing sample data');
  await page.getByRole('button', { name: 'Open quick create menu' }).click();
  await page.getByRole('button', { name: 'Transaction', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
  const type = dialog.getByRole('combobox', { name: 'Transaction Type', exact: true });
  const category = dialog.getByRole('combobox', { name: 'Category', exact: true });
  const label = dialog.getByText('Transaction Type *', { exact: true });
  const regularSize = await label.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const enlargedSize = Math.ceil(regularSize * 1.5);
  await dialog.locator('form').evaluate((form, size) => form.style.setProperty('--dn-form-label-size', size + 'px'), enlargedSize);
  await expect(label).toHaveCSS('font-size', enlargedSize + 'px');

  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 739 });
    await type.scrollIntoViewIfNeeded();
    const positions = [];
    for (const control of [type, category]) {
      await expect(control).toBeInViewport();
      const bounds = await control.evaluate(button => {
        const box = button.getBoundingClientRect();
        const caption = button.closest('.dn-transaction-field').querySelector(':scope > span');
        const value = button.firstElementChild;
        return {
          top: box.top, left: box.left, right: box.right, height: box.height,
          captionFits: caption.scrollWidth <= caption.clientWidth + 1 && caption.getBoundingClientRect().bottom <= box.top + 1,
          valueFits: value.scrollWidth <= value.clientWidth + 1,
        };
      });
      expect(bounds.captionFits).toBe(true);
      expect(bounds.valueFits).toBe(true);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(width);
      positions.push(bounds);
    }
    expect(Math.abs(positions[0].top - positions[1].top)).toBeLessThan(1);
    expect(positions[0].right).toBeLessThanOrEqual(positions[1].left);
  }

  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 430, height: 739 });
  await page.goto('/events');
  await page.getByRole('button', { name: 'Open Explore DN · Our little getaway', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Explore DN · Our little getaway sections' });
  const finance = nav.getByRole('link', { name: 'Finance', exact: true });
  const pdf = nav.getByRole('link', { name: 'PDF', exact: true });
  await expect(finance).toHaveText('Finance', { useInnerText: true });
  await expect(pdf).toHaveText('PDF', { useInnerText: true });
  await finance.click();
  await expect(finance).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/\/transactions$/);
  await pdf.click();
  await expect(pdf).toHaveAttribute('aria-current', 'page');
  const studio = page.locator('section[aria-label="PDF Studio"]');
  await expect(studio).toHaveCount(1);
  await expect(studio).toBeVisible();
});
