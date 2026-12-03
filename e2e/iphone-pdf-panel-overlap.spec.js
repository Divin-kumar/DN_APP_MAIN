import { expect, test } from '@playwright/test';
import { seedGuest } from './fixtures.js';

test.use({ isMobile: true, hasTouch: true });

for (const { width, height, theme, edge } of [
  { width: 320, height: 740, theme: 'light', edge: 'left' },
  { width: 430, height: 932, theme: 'dark', edge: 'right' },
]) {
  test(`PDF panels and controls are clear of the tabs and + at ${width}px ${theme}`, async ({ page }, testInfo) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height });
    const dockKey = 'dn_list_state_guest_mobile-command';
    const position = { floating: true, edge, y: 0.65 };
    await page.addInitScript(({ dockKey, position }) => {
      if (!localStorage.getItem(dockKey)) localStorage.setItem(dockKey, JSON.stringify(position));
    }, { dockKey, position });

    let errors;
    let momentId = 'moment-one';
    if (width === 430) {
      // The reported screen is the actual public Guest tour's Journal Moment.
      errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/login');
      await page.getByRole('button', { name: 'Continue as Guest' }).tap();
      await expect.poll(() => page.evaluate(() =>
        JSON.parse(localStorage.getItem('dn_dev_fixture_data') || '{}').imagesReady),
      { timeout: 20000 }).toBe(true);
      momentId = await page.evaluate(() => JSON.parse(localStorage.getItem('dn_dev_fixture_data')).events[0].id);
    } else {
      errors = await seedGuest(page, { theme });
    }
    await page.goto(`/events/${encodeURIComponent(momentId)}/story`);
    const plus = page.getByRole('button', { name: 'Open quick create menu' });
    await expect(plus).toHaveCSS('position', 'fixed');
    await page.locator('.dn-moment-nav').getByRole('link', { name: 'PDF Studio' }).tap();
    await expect(page.getByRole('button', { name: 'Download customized PDF' })).toBeEnabled({ timeout: 35000 });
    await expect(page.getByRole('banner').getByRole('button', { name: 'Open quick create menu' })).toBeVisible();
    const main = page.locator('main.dn-content');
    const createBounds = await plus.boundingBox();
    const themeBounds = await page.locator('.dn-header .theme-toggle').boundingBox();
    expect(createBounds.y + createBounds.height).toBeLessThanOrEqual((await main.boundingBox()).y);
    expect(Math.abs(createBounds.y + createBounds.height / 2 - themeBounds.y - themeBounds.height / 2)).toBeLessThanOrEqual(1);

    const design = page.getByRole('region', { name: 'PDF customization' });
    const panelTopClear = (panel) => {
      const tabRail = document.querySelector('.dn-moment-nav').getBoundingClientRect();
      const scroller = document.querySelector('main.dn-content').getBoundingClientRect();
      return panel.getBoundingClientRect().top >= tabRail.bottom &&
        Math.abs(tabRail.top - scroller.top) <= 1;
    };
    await page.getByRole('button', { name: 'Go to PDF design' }).tap();
    await expect.poll(() => design.evaluate(panelTopClear)).toBe(true);
    await expect(design).toHaveCSS('border-inline-start-width', '1px');
    await expect(design).toHaveCSS('border-inline-end-width', '1px');
    await expect(design).toHaveCSS('border-bottom-right-radius', '17px');
    const style = design.getByRole('button', { name: 'PDF design Minimal' });
    await expect(style).toBeInViewport({ ratio: 1 });
    for (const name of ['Heritage', 'Editorial', 'Minimal']) {
      const tile = design.getByRole('button', { name: 'PDF design ' + name });
      expect(await tile.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [r.left + 5, r.right - 5].every((x) =>
          [r.top + 5, r.bottom - 5].every((y) => el.contains(document.elementFromPoint(x, y))));
      })).toBe(true);
    }
    await testInfo.attach('pdf-design-frame', {
      body: await page.screenshot({ path: testInfo.outputPath('pdf-design-frame.png'), animations: 'disabled' }),
      contentType: 'image/png',
    });
    await style.tap();
    await expect(style).toHaveAttribute('aria-pressed', 'true');

    await main.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect.poll(() => design.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return bounds.bottom <= el.closest('main').getBoundingClientRect().bottom + 1 &&
        bounds.bottom > el.closest('main').querySelector('.dn-moment-nav').getBoundingClientRect().bottom;
    })).toBe(true);
    await testInfo.attach('pdf-design-bottom', {
      body: await page.screenshot({ path: testInfo.outputPath('pdf-design-bottom.png'), animations: 'disabled' }),
      contentType: 'image/png',
    });

    await design.getByRole('button', { name: 'Back to PDF preview' }).tap();
    await expect.poll(() => page.getByRole('region', { name: 'PDF page preview' }).evaluate(panelTopClear)).toBe(true);
    const pager = page.getByRole('navigation', { name: 'PDF page navigation', exact: true });
    await pager.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await expect.poll(() => pager.evaluate(panelTopClear)).toBe(true);
    const go = pager.getByRole('button', { name: 'Go to PDF page' });
    expect(await go.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })).toBe(true);

    await plus.tap();
    const menu = page.getByRole('dialog', { name: 'Navigate & create' });
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: 'Close dialog' }).tap();
    await page.locator('.dn-moment-nav').getByRole('link', { name: 'Story', exact: true }).tap();
    await expect(plus).toHaveCSS('position', 'fixed');
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), dockKey)).toEqual(position);
    expect(errors).toEqual([]);
  });
}
