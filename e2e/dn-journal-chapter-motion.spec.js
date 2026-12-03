import { test, expect } from '@playwright/test';
import { seedGuest } from './fixtures.js';

test.use({ hasTouch: true, isMobile: true });

const chapterActivities = Array.from({ length: 7 }, (_, index) => ({
  id: `motion-chapter-${index}`,
  title: `Journal chapter ${index + 1}`,
  date: `2026-10-${String(10 + index).padStart(2, '0')}`,
  status: 'in-progress',
  description: `<p>Chapter ${index + 1} remains part of the saved Story.</p>`,
}));

test('Journal dates and stars animate as chapters enter during mobile scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await seedGuest(page, {
    theme: 'light',
    moments: [{
      id: 'motion-journal', name: 'A week in the Journal', type: 'Vacation', date: '2026-10-10',
      activities: chapterActivities, memories: [], attachments: [],
    }],
    incomes: [], expenses: [],
  });

  await page.goto('/events/motion-journal/story');
  const journal = page.locator('.dn-v2-story[data-presentation="journey"]');
  const dates = journal.locator('.dn-journal-page-date');
  await expect(dates).toHaveCount(7);

  const target = dates.nth(3);
  await expect(target).not.toHaveAttribute('data-motion-entered', 'true');
  expect(await target.evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThan(844);
  const before = await target.evaluate((node) => ({ width: node.offsetWidth, height: node.offsetHeight }));

  await page.mouse.move(195, 600);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (await target.getAttribute('data-motion-entered')) break;
    await page.mouse.wheel(0, 420);
  }
  await expect.poll(() => target.evaluate((node) => {
    let position = window.scrollY;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      position = Math.max(position, parent.scrollTop);
    }
    return position;
  })).toBeGreaterThan(0);
  await expect(target).toHaveAttribute('data-motion-entered', 'true');
  await expect(target.locator('time')).toHaveCSS('animation-name', 'dn-journal-date-luminous');
  await expect(target.locator('span[aria-hidden="true"]').first()).toHaveCSS('animation-name', 'dn-story-star-ink');
  expect(await target.evaluate((node) => getComputedStyle(node, '::after').animationName))
    .toBe('dn-journal-chapter-flare');
  expect(await target.evaluate((node) => ({ width: node.offsetWidth, height: node.offsetHeight }))).toEqual(before);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedTarget = dates.nth(6);
  await page.mouse.move(195, 600);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (await reducedTarget.getAttribute('data-motion-entered')) break;
    await page.mouse.wheel(0, 420);
  }
  await expect(reducedTarget).toHaveAttribute('data-motion-entered', 'true');
  await expect(reducedTarget.locator('time')).toHaveCSS('animation-name', 'none');
  await expect(reducedTarget.locator('span[aria-hidden="true"]').first()).toHaveCSS('animation-name', 'none');
  expect(await reducedTarget.evaluate((node) => getComputedStyle(node, '::after').animationName)).toBe('none');
  expect(errors).toEqual([]);
});
