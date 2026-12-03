import { expect, test } from '@playwright/test';
import { addOriginal, calendarDate, fixtureMoments, seedGuest } from './fixtures.js';

test.use({ isMobile: true, hasTouch: true });

async function tapPinnedTab(page, tab) {
  // Tap the visible rail without Playwright scrolling the old section first.
  await expect(tab).toBeInViewport({ ratio: 0.9 });
  const { x, y, width, height } = await tab.boundingBox();
  await page.touchscreen.tap(x + width / 2, y + height / 2);
}

async function openDeepPdfVisit(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await seedGuest(page, { theme: 'dark' });
  await page.addInitScript(() => {
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    let gate;
    window.holdPdfPreview = () => {
      window.pdfPreviewHeld = false;
      gate = new Promise((resolve) => {
        window.releasePdfPreview = () => {
          gate = null;
          resolve();
        };
      });
    };
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!gate || type !== 'image/jpeg') return toBlob.call(this, callback, type, quality);
      window.pdfPreviewHeld = true;
      void gate.then(() => toBlob.call(this, callback, type, quality));
    };
  });

  await page.goto('/events/moment-one/story');
  // Exercise the app's restoration without help from Chromium's scroll anchoring.
  await page.addStyleTag({ content: 'main.dn-content { overflow-anchor: none; }' });
  const rail = page.locator('.dn-moment-nav');
  const story = rail.getByRole('link', { name: 'Story', exact: true });
  const pdf = rail.getByRole('link', { name: 'PDF Studio', exact: true });
  const scroller = page.locator('main.dn-content');
  const download = page.getByRole('button', { name: 'Download customized PDF' });
  const scrollTop = () => scroller.evaluate((element) => element.scrollTop);
  await pdf.tap();
  await expect(download).toBeEnabled({ timeout: 45000 });
  const deepPosition = await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight - element.clientHeight - 20;
    return element.scrollTop;
  });
  expect(deepPosition).toBeGreaterThan(800);
  await expect.poll(scrollTop).toBe(deepPosition);
  return { errors, story, pdf, download, scrollTop, deepPosition };
}

test('Back and Forward restore a deep PDF Design position after the first preview renders', async ({ page }) => {
  const { errors, story, pdf, download, scrollTop, deepPosition } = await openDeepPdfVisit(page);
  await tapPinnedTab(page, story);
  await expect(story).toHaveAttribute('aria-current', 'page');
  for (const direction of ['Back', 'Forward']) {
    await page.evaluate(() => window.holdPdfPreview());
    try {
      if (direction === 'Back') await page.goBack();
      else await page.goForward();
      await expect(pdf).toHaveAttribute('aria-current', 'page');
      await expect.poll(() => page.evaluate(() => window.pdfPreviewHeld)).toBe(true);
      await expect(download).toBeDisabled();
    } finally {
      await page.evaluate(() => window.releasePdfPreview?.());
    }
    await expect(download).toBeEnabled({ timeout: 45000 });
    await expect.poll(async () => Math.abs((await scrollTop()) - deepPosition),
      { message: direction + ' restores the saved PDF Design scroll position' }).toBeLessThan(3);
    if (direction === 'Back') {
      await page.goBack();
      await expect(story).toHaveAttribute('aria-current', 'page');
    }
  }
  expect(errors).toEqual([]);
});

test('manual scrolling takes priority over pending PDF history restoration', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { errors, story, pdf, download, scrollTop, deepPosition } = await openDeepPdfVisit(page);
  await tapPinnedTab(page, story);
  await expect(story).toHaveAttribute('aria-current', 'page');

  await page.evaluate(() => window.holdPdfPreview());
  let manualPosition;
  try {
    await page.goBack();
    await expect(pdf).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => page.evaluate(() => window.pdfPreviewHeld)).toBe(true);
    await expect(download).toBeDisabled();
    const beforeInput = await scrollTop();
    await page.mouse.move(140, 600);
    await page.mouse.wheel(0, beforeInput > 700 ? -600 : 600);
    await expect.poll(async () => Math.abs((await scrollTop()) - beforeInput)).toBeGreaterThan(200);
    manualPosition = await scrollTop();
    expect(Math.abs(manualPosition - deepPosition)).toBeGreaterThan(200);
  } finally {
    await page.evaluate(() => window.releasePdfPreview?.());
  }

  await expect(download).toBeEnabled({ timeout: 45000 });
  await expect.poll(async () => Math.abs((await scrollTop()) - manualPosition)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

for (const { width, height, theme, reducedMotion } of [
  { width: 390, height: 844, theme: 'dark', reducedMotion: 'no-preference' },
  { width: 568, height: 320, theme: 'light', reducedMotion: 'reduce' },
]) {
  test(`Moment keeps tabs steady and opens PDF at its start at ${width}px ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion });
    const moments = fixtureMoments();
    moments[0].activities.push(...Array.from({ length: 8 }, (_, index) => ({
      id: `chapter-${index}`, title: `Recorded chapter ${index}`, date: calendarDate(-index - 4),
      completed: true, description: 'A long entry for exercising the reading position. '.repeat(18),
    })));
    const errors = await seedGuest(page, { moments, theme });

    const moduleGate = Promise.withResolvers();
    await page.route('**/src/components/events/MomentPdfStudio.jsx', async (route) => {
      await moduleGate.promise;
      await route.continue();
    });
    const workspace = page.locator('.dn-moment-workspace');
    const rail = workspace.locator('.dn-moment-nav');
    const scroller = page.locator('main.dn-content');
    const active = (name) => rail.getByRole('link', { name, exact: true });
    const heroHeight = () => workspace.locator('.event-moment-hero').evaluate((element) => element.offsetHeight);
    const railTop = () => rail.evaluate((element) => element.getBoundingClientRect().top);

    try {
      await page.goto('/events/moment-one/story');
      await expect(active('Story')).toHaveAttribute('aria-current', 'page');
      const storyHeroHeight = await heroHeight();

      await active('Activities').tap();
      await expect(active('Activities')).toHaveAttribute('aria-current', 'page');
      await expect.poll(heroHeight).toBe(storyHeroHeight);
      await active('Story').tap();
      await expect(active('Story')).toHaveAttribute('aria-current', 'page');

      if (height === 320) {
        expect(await scroller.evaluate((element) => element.getBoundingClientRect().bottom))
          .toBeGreaterThanOrEqual(height - 5);
      }
      await scroller.evaluate((element) => { element.scrollTop = 1200; });
      const storyPosition = await scroller.evaluate((element) => element.scrollTop);
      expect(storyPosition).toBeGreaterThan(1000);
      const pinnedRail = await railTop();

      await active('PDF Studio').tap();
      await expect(active('PDF Studio')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('status', { name: 'Loading PDF Studio' })).toBeVisible();
      await expect.poll(async () => Math.abs(await railTop() - pinnedRail)).toBeLessThan(3);
      expect(await scroller.evaluate((element) => element.scrollTop)).toBeLessThan(350);
      moduleGate.resolve();

      const preview = page.getByRole('region', { name: 'PDF page preview' });
      await expect(preview.getByText('Your memory book')).toBeInViewport();
      await expect(page.getByRole('button', { name: 'Download customized PDF' })).toBeEnabled({ timeout: 45000 });
      await expect(active('PDF Studio').locator('.dn-moment-nav-motion-underline')).toHaveCount(1);
      await expect(workspace.locator('.dn-moment-panel')).toHaveCSS('animation-name',
        reducedMotion === 'reduce' ? 'none' : 'dn-motion-content-ready');
      const pdfPosition = await scroller.evaluate((element) => element.scrollTop);

      await page.goBack();
      await expect(active('Story')).toHaveAttribute('aria-current', 'page');
      await expect.poll(async () => Math.abs(await scroller.evaluate((element) => element.scrollTop) - storyPosition))
        .toBeLessThan(3);
      await page.goForward();
      await expect(active('PDF Studio')).toHaveAttribute('aria-current', 'page');
      await expect(preview.getByText('Your memory book')).toBeInViewport();
      await expect.poll(async () => Math.abs(await scroller.evaluate((element) => element.scrollTop) - pdfPosition))
        .toBeLessThan(3);
      expect(errors).toEqual([]);
    } finally {
      moduleGate.resolve();
    }
  });
}

test('Story contains imported titles and lines up Journal writing with its photos', async ({ page }) => {
  const moments = fixtureMoments();
  const longTitle = 'UnbrokenImportedJournalName'.repeat(16);
  Object.assign(moments[0].activities[0], {
    title: longTitle, completed: true, date: calendarDate(-4),
  });
  moments[0].memories[0].title = longTitle;
  const errors = await seedGuest(page, { moments });
  await addOriginal(page);

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/events/moment-one/story');
    const legacy = page.locator('.dn-v2-story-reflections h4');
    await expect(legacy).toHaveText(longTitle);
    expect(await legacy.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);

    const chapter = page.locator('.dn-journal-chapter[data-story-activity="shared"]');
    await expect(chapter).toBeVisible();
    const { deltaLeft, deltaRight, arrowOffset } = await chapter.evaluate((element) => {
      const body = element.querySelector('.dn-v2-story-entry-body').getBoundingClientRect();
      const album = element.querySelector('.dn-journal-gallery').getBoundingClientRect();
      const heading = element.querySelector('h4 a > span').getBoundingClientRect();
      const arrow = element.querySelector('h4 a > svg').getBoundingClientRect();
      return { deltaLeft: body.left - album.left, deltaRight: body.right - album.right, arrowOffset: arrow.top - heading.top };
    });
    expect(Math.abs(deltaLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(deltaRight)).toBeLessThanOrEqual(1);
    expect(Math.abs(arrowOffset)).toBeLessThan(20);
  }
  expect(errors).toEqual([]);
});

for (const { width, height, theme } of [
  { width: 568, height: 320, theme: 'dark' },
  { width: 1280, height: 650, theme: 'light' },
]) {
  test(`PDF fits the entire paper before zoom at ${width}px ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    const errors = await seedGuest(page, { theme });
    await page.goto('/events/moment-one/pdf');
    const viewport = page.getByLabel('PDF document page', { exact: true });
    const paper = viewport.locator('img');
    await expect(paper).toBeVisible({ timeout: 30000 });
    await expect.poll(() => paper.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);

    const bounds = () => viewport.evaluate((element) => {
      const frame = element.getBoundingClientRect();
      const image = element.querySelector('img').getBoundingClientRect();
      return {
        bottomInset: Math.round(frame.bottom - image.bottom),
        verticalOverflow: element.scrollHeight - element.clientHeight,
        horizontalOverflow: element.scrollWidth - element.clientWidth,
      };
    });
    await expect.poll(bounds).toMatchObject({ verticalOverflow: 0, horizontalOverflow: 0 });
    expect((await bounds()).bottomInset).toBeGreaterThanOrEqual(2);
    if (height === 320) {
      await viewport.evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await expect.poll(() => viewport.evaluate((element) => {
        const frame = element.getBoundingClientRect();
        const tabs = document.querySelector('.dn-moment-nav').getBoundingClientRect();
        const shell = document.querySelector('main.dn-content').getBoundingClientRect();
        return frame.top >= tabs.bottom - 1 && frame.bottom <= shell.bottom + 1;
      })).toBe(true);
      await testInfo.attach('pdf-landscape-fitted', {
        body: await page.screenshot({ path: testInfo.outputPath('pdf-fitted-568.png'), animations: 'disabled' }),
        contentType: 'image/png',
      });
    }

    await page.getByRole('button', { name: 'Zoom in PDF preview' }).click();
    await expect.poll(async () => (await bounds()).verticalOverflow).toBeGreaterThan(10);
    await page.getByRole('button', { name: 'Reset PDF preview zoom' }).click();
    await expect.poll(bounds).toMatchObject({ verticalOverflow: 0, horizontalOverflow: 0 });
    expect(errors).toEqual([]);
  });
}
