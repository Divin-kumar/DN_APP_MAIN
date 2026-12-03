import { expect, test } from '@playwright/test';
import { calendarDate, fixtureMoments, openUniversalTransaction, seedGuest } from './fixtures.js';

const longName = 'UnbrokenName'.repeat(30);

function wrappedInside(element) {
  const box = element.getBoundingClientRect();
  const parent = element.parentElement.getBoundingClientRect();
  return box.left >= parent.left - 1 && box.right <= parent.right + 1 &&
    element.scrollWidth <= element.clientWidth + 1;
}

for (const theme of ['light', 'dark']) {
  test(`Finance and Moment details contain unbroken text in ${theme}`, async ({ page }) => {
    const moments = fixtureMoments();
    moments[0].name = longName;
    moments[0].activities[0].title = longName;
    const errors = await seedGuest(page, { theme, moments });
    for (const width of [320, 820, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/events/moment-one/overview');
      const title = page.locator('.dn-moment-workspace .event-moment-content h1');
      await expect(title).toHaveText(longName);
      await expect(title).toBeVisible();
      expect(await title.evaluate(wrappedInside), `Moment title at ${width}px`).toBe(true);

      await page.goto('/events/moment-one/transactions');
      const row = page.locator('.dn-transaction-card').filter({ hasText: 'Room deposit' }).first();
      await expect(row).toBeVisible();
      const details = row.locator('.dn-transaction-details');
      await details.locator('summary').click();
      const names = details.locator('.dn-transaction-details-content > small').filter({ hasText: longName });
      expect(await names.count()).toBeGreaterThan(0);
      for (const name of await names.all()) {
        expect(await name.evaluate(wrappedInside), `Transaction details at ${width}px`).toBe(true);
      }
    }
    expect(errors).toEqual([]);
  });

  test(`Compact form and theme surfaces keep their edges in ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const errors = await seedGuest(page, { theme });
    await page.goto('/settings/appearance');
    const preview = page.locator('.dn-appearance-theme-preview').first();
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((element) => {
      const shape = element.querySelector('i:last-child');
      return shape.getBoundingClientRect().bottom <= element.getBoundingClientRect().bottom + 1;
    })).toBe(true);
    const headings = page.locator('.dn-appearance-theme-copy strong');
    await expect(headings).toHaveCount(2);
    const headingTops = await headings.evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().top));
    expect(Math.abs(headingTops[0] - headingTops[1])).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`appearance-320-${theme}.png`), animations: 'disabled' });

    await page.goto('/financials/transactions');
    await openUniversalTransaction(page);
    const dialog = page.getByRole('dialog', { name: 'Add Transaction' });
    const body = dialog.locator('.dn-modal-body');
    const summary = body.locator('summary').filter({ hasText: 'More options' });
    await summary.click();
    const disclosure = dialog.locator('.dn-form-reveal > div').filter({
      has: page.getByRole('combobox', { name: 'Linked Moment' }),
    });
    await expect(disclosure).toHaveCSS('overflow', 'visible');
    expect(await body.evaluate((element) => {
      const style = getComputedStyle(element);
      return element.scrollWidth <= element.clientWidth + 1 &&
        parseFloat(style.paddingInlineStart) >= 4 &&
        parseFloat(style.paddingInlineEnd) >= 4;
    })).toBe(true);
    expect(errors).toEqual([]);
  });

  test(`Finance figures fit their available panel width in ${theme}`, async ({ page }) => {
    const errors = await seedGuest(page, {
      theme,
      incomes: [{ id: 'large-income', name: 'Budget', amount: 9876543, date: calendarDate(-2) }],
      expenses: [{ id: 'large-expense', name: 'Deposit', amount: 5432198, date: calendarDate(-2) }],
    });
    for (const width of [320, 768, 820, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/insights');
      const totals = page.locator('.financial-insight-totals strong');
      const values = page.locator('.insights-expense-chart .insights-bar-column > span');
      await expect(totals).toHaveCount(3);
      await expect(values).toHaveCount(6);
      expect(await totals.evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)),
        `Finance totals at ${width}px`).toBe(true);
      expect(await values.evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)),
        `Expense chart labels at ${width}px`).toBe(true);
      const bottoms = await page.locator('.insights-expense-chart .insights-bar-column > i').evaluateAll(
        (bars) => bars.map((bar) => bar.getBoundingClientRect().bottom));
      expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });

  test(`Journal files and PDF thumbnails keep their compact bounds in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const moments = fixtureMoments();
    moments[0].type = 'Vacation';
    moments[0].activities[0].completed = true;
    moments[0].activities[0].date = calendarDate(-3);
    moments[0].attachments = Array.from({ length: 8 }, (_, index) => ({
      id: `file-${index}`, activityId: 'shared', name: `Trip notes ${index}.txt`, type: 'text/plain',
    }));
    await seedGuest(page, { moments, theme });
    await page.goto('/events/moment-one/overview');
    const files = page.locator('.dn-journal-page .dn-story-files .dn-attachment-gallery.is-compact').first();
    await expect(files).toBeVisible();
    expect(await files.evaluate((element) => element.scrollWidth > element.clientWidth &&
      element.getBoundingClientRect().height < 140)).toBe(true);

    await page.goto('/events/moment-one/pdf');
    const toggle = page.getByRole('button', { name: 'Toggle PDF page thumbnails' });
    await expect(toggle).toBeVisible({ timeout: 35000 });
    if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
    const thumbnail = page.locator('.dn-pdf-page-thumbnails button').first();
    await expect(thumbnail).toBeVisible();
    await page.keyboard.press('Tab');
    await thumbnail.focus();
    await expect(thumbnail).toBeFocused();
    await expect(thumbnail).toHaveCSS('outline-offset', '-3px');
    expect(await thumbnail.evaluate((element) => {
      const style = getComputedStyle(element);
      return parseFloat(style.outlineWidth) > 0 && parseFloat(style.outlineOffset) < 0;
    })).toBe(true);
  });
}
