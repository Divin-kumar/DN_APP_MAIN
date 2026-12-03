import { test, expect } from '@playwright/test';
import { seedGuest } from './fixtures.js';

test.use({ hasTouch: true, isMobile: true });

for (const { width, theme } of [
  { width: 320, theme: 'dark' },
  { width: 390, theme: 'light' },
]) {
  test(`DN mark, empty state and Finance motion at ${width}px ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const errors = await seedGuest(page, {
      theme,
      moments: [],
      incomes: [{ id: 'motion-income', name: 'Planning fund', amount: 4800, date: '2026-11-01', type: 'Other' }],
      expenses: [{ id: 'motion-expense', name: 'Travel deposit', amount: 1250, date: '2026-11-02', category: 'Travel' }],
    });

    await page.goto('/events');
    const brand = page.locator('.dn-shell .dn-header .brand-mark');
    await expect(brand).toHaveCount(1);
    await expect(brand).toHaveCSS('animation-name', 'dn-brand-arrive');
    expect(await brand.evaluate((node) => getComputedStyle(node, '::before').animationName)).toBe('dn-brand-halo');
    expect(await brand.evaluate((node) => getComputedStyle(node, '::after').animationName)).toBe('dn-brand-sheen');

    const empty = page.locator('.dn-discovery-empty');
    await expect(empty).toBeVisible();
    const emptyIcon = empty.locator('.dn-discovery-empty-icon');
    await expect(emptyIcon).toHaveCSS('animation-name', 'dn-empty-icon-arrive');
    expect(await emptyIcon.evaluate((node) => getComputedStyle(node, '::before').animationName)).toBe('dn-empty-icon-ring');
    const emptyIconSize = await emptyIcon.evaluate((node) => ({ width: node.offsetWidth, height: node.offsetHeight }));

    const loadingMark = await page.evaluate(() => {
      const mark = document.createElement('span');
      mark.className = 'loading-skeleton-mark';
      document.body.append(mark);
      return getComputedStyle(mark, '::after').animationName;
    });
    expect(loadingMark).toBe('dn-loading-orbit');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(brand).toHaveCSS('animation-name', 'none');
    expect(await brand.evaluate((node) => getComputedStyle(node, '::before').animationName)).toBe('none');
    await expect(emptyIcon).toHaveCSS('animation-name', 'none');
    expect(await emptyIcon.evaluate((node) => getComputedStyle(node, '::before').animationName)).toBe('none');
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.loading-skeleton-mark'), '::after').animationName))
      .toBe('none');
    expect(await emptyIcon.evaluate((node) => ({ width: node.offsetWidth, height: node.offsetHeight }))).toEqual(emptyIconSize);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/insights');
    const views = page.getByRole('group', { name: 'Insights view' });
    const firstChartBar = page.locator('.insights-page .insights-bar-chart .insights-bar-column > i > b').first();
    await expect(firstChartBar).toHaveCSS('animation-name', 'dn-finance-chart-rise');
    await views.getByRole('button', { name: 'Finance' }).click();
    const summary = page.locator('.insights-page .dn-finance-month-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toHaveCSS('animation-name', 'dn-finance-summary-arrive');
    await expect(summary.locator('.dn-finance-balance')).toHaveCSS('animation-name', 'dn-finance-balance-gleam');
    const recordsBefore = await page.evaluate(() => ({
      income: localStorage.getItem('dn_guest_incomes'),
      expenses: localStorage.getItem('dn_guest_expenses'),
    }));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await views.getByRole('button', { name: 'Overview' }).click();
    await expect(firstChartBar).toHaveCSS('animation-name', 'none');
    await views.getByRole('button', { name: 'Finance' }).click();
    await expect(summary).toHaveCSS('animation-name', 'none');
    await expect(summary.locator('.dn-finance-balance')).toHaveCSS('animation-name', 'none');
    expect(await page.evaluate(() => ({
      income: localStorage.getItem('dn_guest_incomes'),
      expenses: localStorage.getItem('dn_guest_expenses'),
    }))).toEqual(recordsBefore);
    await page.evaluate(() => document.querySelector('.loading-skeleton-mark')?.remove());
    expect(errors).toEqual([]);
  });
}
