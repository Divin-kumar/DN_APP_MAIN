import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { seedGuest } from './fixtures.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

for (const [width, theme] of [[390, 'dark'], [1280, 'light']]) {
  test(`release information and refresh preserve Guest records at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height:900 });
    const errors = await seedGuest(page, { theme });
    await page.goto('/settings/about');
    await expect(page.locator('.about-version-footer')).toContainText(`v${version}`);
    const release = page.locator('.settings-section').filter({ has:page.getByRole('heading', { name:`What's New in v${version}`, exact:true }) });
    // What's New describes the installed release; earlier DN 2.0 features belong in expandable Version History.
    // Release notes describe the installed build, not historic 2.0 features.
    for (const text of (version === '2.3.15'
      ? ['Security maintenance', 'Reduce Motion', 'PDF Studio preserve reading positions']
      : version === '2.3.14'
      ? ['Sign-in preserves', 'Guest', 'Tasks and Insights']
      : version === '2.3.12'
      ? ['More options', 'glass finish', 'recurring Tasks and expense plans', 'category breakdowns']
      : version === '2.3.11'
      ? ['Search and Refine', 'Data & Backup', 'Insights', 'PDF Studio']
      : version === '2.3.10'
      ? ['Bottom sheets', 'profile dropdown', 'Action menus', 'Search']
      : version === '2.3.9'
      ? ['Search and Refine', 'blue circular +', 'double-tap Back', 'Pull a mobile navigation', 'Moment, Activity, Task and Transaction']
      : version === '2.3.8'
      ? ['About, Settings', '88px reserved gap', 'Search and Refine', 'independent +']
      : version === '2.3.7'
      ? ['Pages without Search', 'full available scrolling area', 'floating +']
      : version === '2.3.6'
      ? ['Search-free screens', 'blank toolbar', 'Search and Refine', 'frosted controls']
      : version === '2.3.5'
      ? ['cancelled activities', 'Journal', 'Diary', 'Tasks']
      : version === '2.3.4'
      ? ['Story', 'Settings', 'Tasks', 'Dashboard']
      : version === '2.3.3'
      ? ['Task', 'Moment', 'Gallery', 'filter']
      : version === '2.3.2'
      ? ['Dashboard Tasks', 'selected Task', 'filter']
      : version === '2.3.1'
      ? ['Dashboard Tasks', 'Applied filters', 'Task sorting']
      : version === '2.3.0'
      ? ['Cleaner Tasks', 'Independent Tasks', 'PDF page theme']
      : version === '2.2.0'
      ? ['Story pages', 'PDF Studio', 'New day, new page', 'Activity Detail']
      : version === '2.1.4'
        ? ['independent Activities', 'Clear time', 'PDF Studio']
      : version === '2.1.3'
        ? ['Export CSV', 'More options', 'Diary and Journal dates']
        : ['More options'])) {
      await expect(release).toContainText(text);
    }
    await page.getByText('Earlier releases', { exact: true }).click();
    const foundation = page.locator('.dn-about-release-entry[data-version="2.0.0"]');
    await expect(foundation).not.toHaveAttribute('open');
    await foundation.locator('summary').click();
    await expect(foundation).toHaveAttribute('open');
    for (const text of ['Journal, Diary and Tasks', 'PDF Studio', 'Cash and Online', 'Recovery backups', 'Guest examples', 'Coming Soon']) {
      await expect(foundation).toContainText(text);
    }
    const writing = page.locator('.dn-about-guide-entry').filter({ has:page.getByText('Writing and greetings', { exact:true }) });
    await writing.locator('summary').click();
    await expect(writing).toContainText('read-only reflections');
    const information = page.locator('.settings-section').filter({ has:page.getByRole('heading', { name:'Version Information', exact:true }) });
    await expect(information).toContainText('Build date');
    await expect(information).toContainText('Test');
    await expect(information).not.toContainText('Production');
    const saved = await page.evaluate(() => ['dn_guest_eventGroups', 'dn_guest_incomes', 'dn_guest_expenses', 'dn_preferences'].map((key) => localStorage.getItem(key)));
    await page.getByRole('button', { name:'Refresh app', exact:true }).click();
    await expect(page.locator('.about-version-footer')).toContainText(`v${version}`);
    expect(await page.evaluate(() => ['dn_guest_eventGroups', 'dn_guest_incomes', 'dn_guest_expenses', 'dn_preferences'].map((key) => localStorage.getItem(key)))).toEqual(saved);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
    await page.screenshot({ path:`.verification/phase9-about-${width}.png` });
  });
}
