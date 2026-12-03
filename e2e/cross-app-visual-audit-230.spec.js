import { test, expect } from '@playwright/test';
import { calendarDate, fixtureMoments, seedGuest } from './fixtures.js';

// Source-controlled screenshot evidence. Synthetic Guest only, read-only.
const routes = [
  ['01-dashboard', '/dashboard'],
  ['02-tasks', '/tasks'],
  ['03-moments', '/events'],
  ['04-activities', '/activities'],
  ['04a-diary', '/events/layout-diary/overview'],
  ['04b-journal', '/events/layout-journal/overview'],
  ['05-story', '/events/moment-one/story'],
  ['06-gallery', '/events/moment-one/gallery'],
  ['06a-moment-overview', '/events/moment-one/overview'],
  ['07-moment-activities', '/events/moment-one/activities'],
  ['08-activity-detail', '/events/moment-one/activities/shared'],
  ['09-moment-transactions', '/events/moment-one/transactions'],
  ['10-all-transactions', '/financials/transactions'],
  ['11-insights', '/insights'],
  ['11a-finance', '/insights'],
  ['12-settings', '/settings'],
  ['12a-settings-appearance', '/settings/appearance'],
  ['13-settings-list-defaults', '/settings/list-defaults'],
  ['14-settings-code-lists', '/settings/code-lists'],
  ['15-settings-backup', '/settings/data-backup'],
  ['16-settings-about', '/settings/about'],
  ['17-pdf-studio', '/events/moment-one/pdf'],
];
const viewportModes = [
  { width: 320, height: 740, touch: true },
  { width: 430, height: 932, touch: true },
  { width: 568, height: 320, touch: true },
  { width: 820, height: 1180, touch: true },
  { width: 1280, height: 900, touch: false },
].flatMap((mode) => ['light', 'dark'].map((theme) => ({ ...mode, theme })));

for (const { width, height, theme, touch } of viewportModes) {
  test(`read-only cross-app Guest UI audit ${width}px ${theme}`, async ({ browser }, testInfo) => {
    test.setTimeout(240000);
    const page = await browser.newPage({
      baseURL: testInfo.project.use.baseURL,
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: 'reduce',
    });
    try {
      await auditRoutes(page, testInfo, { width, theme });
    } finally {
      await page.close();
    }
  });
}

async function auditRoutes(page, testInfo, { width, theme }) {
  async function capture(step) {
    const name = `${step}-${width}-${theme}`;
    const path = testInfo.outputPath(`${name}.png`);
    await page.screenshot({ path, animations: 'disabled', timeout: 10000 });
    await testInfo.attach(name, { path, contentType: 'image/png' });
  }

  await page.addInitScript((value) => {
    localStorage.setItem('dn_theme_choice', '1');
    localStorage.setItem('dn_preferences', JSON.stringify({ theme: value }));
  }, theme);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  const login = page.locator('.dn-login');
  const privacy = login.locator('.dn-login-privacy');
  await login.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(privacy).toBeInViewport({ ratio: 1 });
  expect(await login.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await login.evaluate((el) => {
    const card = el.querySelector('.dn-login-card');
    const { borderBottomWidth, borderBottomRightRadius } = getComputedStyle(card);
    return borderBottomWidth === '1px' && parseFloat(borderBottomRightRadius) > 0 &&
      card.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1;
  })).toBe(true);
  await capture('00-sign-in');

  const moments = fixtureMoments();
  for (const [id, type] of [['layout-diary', 'Diary'], ['layout-journal', 'Vacation']]) {
    moments.push({
      id, type, name: `Layout audit ${id}`, date: calendarDate(-6), attachments: [],
      activities: [{ id: 'chapter', title: 'An earlier chapter', date: calendarDate(-3),
        completed: true, description: '<p>Writing in a recorded chapter.</p>' }],
    });
  }
  const errors = await seedGuest(page, { theme, moments });
  const findings = [];
  const snapshots = [];
  for (const [step, path] of routes) {
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main.dn-content > .dn-route-transition')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('main.dn-content .loading-skeleton')).toHaveCount(0, { timeout: 20000 });
      if (step === '04a-diary' || step === '04b-journal') {
        await expect(page.locator(step === '04a-diary' ? '.dn-diary-entry' : '.dn-journal-page').first()).toBeVisible();
      }
      if (step === '11a-finance') {
        await page.getByRole('group', { name: 'Insights view' }).getByRole('button', { name: 'Finance', exact: true }).click();
        await expect(page.locator('.dn-finance-month-summary')).toBeVisible();
      }
      if (step === '17-pdf-studio') {
        await expect(page.locator('.dn-pdf-studio-page')).toBeVisible({ timeout: 20000 });
        await expect(page.getByRole('button', { name: 'Download customized PDF' })).toBeEnabled({ timeout: 35000 });
      }
      if (step === '12a-settings-appearance') {
        await expect(page.getByRole('group', { name: 'Color theme' })).toBeVisible();
      }
      if (step === '13-settings-list-defaults') {
        const filter = page.getByRole('button', { name: /Activities filters/ });
        if (await filter.count()) await filter.click();
      }
      const details = await page.evaluate(() => {
        const visible = (node) => node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
        const topHeadings = [...document.querySelectorAll('main h1,main h2,main h3')]
          .filter(visible).slice(0, 8).map((el) => el.textContent.trim().slice(0, 100));
        const viewportWidth = document.documentElement.clientWidth;
        const scrollport = document.querySelector('main.dn-content');
        const canvas = document.querySelector('.dn-route-transition');
        const tabs = document.querySelector('.dn-command-bar');
        const menus = [...document.querySelectorAll('button, [role="combobox"]')].filter(visible);
        const tiny = menus.map(el => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.height > 0 && box.height < 36 && box.width > 0 && box.width < 36)
          .slice(0, 8).map(({ el, box }) => ({ text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0,45),
            w: Math.round(box.width), h: Math.round(box.height) }));
        const overflowing = [...document.querySelectorAll('main *')].filter(visible)
          .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -2 || r.right > viewportWidth + 2); })
          .slice(0, 8).map(el => ({ className: String(el.className || '').slice(0, 72), tag: el.tagName }));
        return {
          theme: document.documentElement.dataset.theme,
          viewportWidth, scrollWidth: document.documentElement.scrollWidth,
          contentOverflow: Math.max(0, scrollport.scrollWidth - scrollport.clientWidth),
          canvasOverflow: Math.max(0, canvas.scrollWidth - canvas.clientWidth),
          headings: topHeadings, smallTargets: tiny, overflowing,
          dialogCount: document.querySelectorAll('[role="dialog"]').length,
          dockVisible: Boolean(tabs && visible(tabs) && getComputedStyle(tabs).display !== 'none'),
        };
      });
      snapshots.push({ step, path, ...details });
      if (details.scrollWidth > details.viewportWidth + 1) findings.push(step + ': document overflow ' + details.scrollWidth + '-' + details.viewportWidth);
      if (details.contentOverflow > 1 || details.canvasOverflow > 1) {
        findings.push(step + ': clipped inside the workspace ' + JSON.stringify({
          content: details.contentOverflow, canvas: details.canvasOverflow, descendants: details.overflowing,
        }));
      }
      if (details.theme !== theme) findings.push(step + ': theme ' + details.theme + ' instead of ' + theme);
      await capture(step);
    } catch (error) {
      findings.push(step + ': ' + String(error?.message || error).slice(0, 340));
      await capture(step + '-error').catch(() => {});
    }
  }
  await testInfo.attach('audit-report-' + width + '-' + theme, {
    body: Buffer.from(JSON.stringify({ width, theme, findings, snapshots, errors }, null, 2)),
    contentType: 'application/json',
  });
  console.log('DN_AUDIT_RESULT ' + JSON.stringify({ width, theme, findings, snapshots: snapshots.map(x => ({
    step:x.step, scrollWidth:x.scrollWidth, viewportWidth:x.viewportWidth, contentOverflow:x.contentOverflow, canvasOverflow:x.canvasOverflow,
    headings:x.headings, smallTargets:x.smallTargets.length, overflowing:x.overflowing.length
  })) }));
  expect(errors).toEqual([]);
  expect(findings).toEqual([]);
}
