import { expect, test } from '@playwright/test';
import { seedGuest } from './fixtures.js';

test.use({ isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });

for (const [width, height, theme] of [[320, 680, 'light'], [320, 680, 'dark'], [430, 932, 'light'], [430, 932, 'dark']]) {
  test(`mobile audit fixes at ${width} × ${height} in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date('2026-11-20T11:00:00+05:30'));
    const errors = await seedGuest(page, { theme, moments: [{
      id: 'home-project', name: 'Home project', type: 'Personal', date: '2026-11-15',
      activities: [{ id: 'electrician', title: 'Book the electrician', date: '2026-11-22' }],
    }], incomes: [], expenses: [] });
    const tasks = [
      { id: 'overdue-task', title: 'Return the library book', dueDate: '2026-11-17', dueTime: '16:00', status: 'in-progress' },
      { id: 'upcoming-task', title: 'Confirm electrician visit', dueDate: '2026-11-22', dueTime: '09:30', status: 'in-progress' },
      { id: 'packing-task', title: 'Pack snacks for the weekend', dueDate: '2026-11-24', status: 'in-progress' },
    ];
    await page.addInitScript(items => localStorage.setItem('dn_guest_tasks', JSON.stringify(items)), tasks);
    const assertSheetMaterial = async (dialog) => {
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveCSS('background-color', theme === 'dark' ? 'rgb(15, 24, 41)' : 'rgb(231, 239, 252)');
      await expect(dialog).toHaveCSS('background-image', /linear-gradient/);
    };

    await page.goto('/dashboard');
    const plus = page.getByRole('button', { name: 'Open quick create menu', exact: true });
    await page.getByRole('button', { name: 'Show Tasks on dashboard', exact: true }).tap();
    const overdue = page.getByRole('link', { name: 'Open Task Return the library book', exact: true });
    await expect(overdue.getByText('3 days overdue', { exact: true })).toHaveCSS('color',
      theme === 'dark' ? 'rgb(255, 146, 154)' : 'rgb(161, 43, 59)');

    if (width === 320) {
      await expect.poll(() => plus.evaluate((button) => {
        const content = document.querySelector('.dn-content').getBoundingClientRect();
        return button.getBoundingClientRect().top - content.bottom;
      })).toBeGreaterThanOrEqual(4);
    }
    await page.getByRole('button', { name: 'Hide Activities on dashboard', exact: true }).tap();
    await expect(page.getByRole('button', { name: 'Show Activities on dashboard', exact: true })).toBeVisible();
    await plus.tap();
    const menu = page.getByRole('dialog', { name: 'Navigate & create', exact: true });
    await assertSheetMaterial(menu);
    await menu.getByRole('button', { name: 'Task', exact: true }).tap();

    const task = page.getByRole('dialog', { name: 'New Task', exact: true });
    await assertSheetMaterial(task);
    const date = task.getByLabel('Due date', { exact: true });
    const time = task.getByLabel('Task time', { exact: true });
    const readable = task.locator('.dn-date-field-readable');
    await expect(date).toHaveValue('2026-11-20');
    await expect(date).toHaveAccessibleDescription('20 Nov 2026');
    await date.fill('2026-05-03');
    await expect(readable).toHaveText('3 May 2026');
    await expect(readable).toHaveAttribute('datetime', '2026-05-03');
    await expect(date).toHaveAccessibleDescription('3 May 2026');
    // Read both controls in the same frame, then require aligned geometry.
    await expect.poll(() => task.evaluate(el => Math.abs(
      el.querySelector('input[type="date"]').getBoundingClientRect().top -
      el.querySelector('input[type="time"]').getBoundingClientRect().top
    ))).toBeLessThan(2);
    await date.fill('');
    await expect(readable).toHaveCount(0);
    await expect(time).toBeDisabled();

    await task.getByRole('textbox', { name: 'Task title' }).fill('Unsaved Task');
    await task.locator('summary').filter({ hasText: 'More options' }).tap();
    await expect(task.getByRole('radio', { name: 'Monthly', exact: true })).toBeVisible();
    const create = task.getByRole('button', { name: 'Create Task', exact: true });
    const cancel = task.getByRole('button', { name: 'Cancel', exact: true });
    for (const button of [create, cancel]) {
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect(button).toBeEnabled();
      expect(await button.evaluate(element => {
        const footer = element.closest('.dn-modal-form-footer');
        const body = footer?.previousElementSibling;
        const bounds = element.getBoundingClientRect();
        return body?.classList.contains('dn-modal-body')
          && body.getBoundingClientRect().bottom <= bounds.top
          && bounds.bottom <= innerHeight
          && document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest('button') === element;
      })).toBe(true);
    }
    await cancel.tap();
    await expect(task).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dn_guest_tasks')))).toEqual(tasks);

    await page.goto('/tasks');
    await page.getByRole('button', { name: 'Refine', exact: true }).tap();
    const refine = page.getByRole('dialog', { name: 'Refine Tasks', exact: true });
    await assertSheetMaterial(refine);
    await expect(refine.getByRole('button', { name: 'Show results', exact: true })).toBeInViewport({ ratio: 1 });
    expect(errors).toEqual([]);
  });
}

test('mobile create actions stay tappable when forms expand or the viewport shrinks', async ({ page }) => {
  const width = 320;
  const errors = await seedGuest(page, { theme: 'dark' });
  for (const [route, kind, title, field] of [
    ['/dashboard', 'Life moment', 'Create a life moment', 'Moment name'],
    ['/dashboard', 'Activity', 'Add an activity', 'Activity title'],
    ['/events/moment-one/activities/shared', 'Add entry', 'Add entry', 'Entry content'],
    ['/tasks', 'Task', 'New Task', 'Task title'],
    ['/financials/transactions', 'Transaction', 'Add Transaction', 'Title *'],
  ]) {
    await page.setViewportSize({ width, height: 680 });
    await page.goto(route);
    await page.getByRole('button', { name: 'Open quick create menu', exact: true }).tap();
    await page.getByRole('button', { name: kind, exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    const viewport = dialog.locator('..');
    const options = dialog.locator('summary').filter({ hasText: 'More options' });
    if (kind !== 'Add entry') await options.tap();
    const save = dialog.locator('button[type="submit"]');
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
    const assertActions = async (visibleBottom) => {
      await expect.poll(() => save.evaluate((button, bottom) => {
        const body = button.closest('[role="dialog"]').querySelector('.dn-modal-body');
        const bounds = button.getBoundingClientRect();
        const target = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
        return button.form === body.querySelector('form') && !body.contains(button)
          && body.getBoundingClientRect().bottom <= bounds.top
          && bounds.bottom <= bottom && button.contains(target);
      }, visibleBottom)).toBe(true);
      await expect(cancel).toBeInViewport({ ratio: 1 });
    };
    await assertActions(680);

    await page.setViewportSize({ width, height: 425 });
    await expect.poll(() => viewport.evaluate(element =>
      element.style.getPropertyValue('--dn-dialog-layout-height'))).toBe('425px');
    await expect(viewport).toHaveAttribute('data-keyboard-open', 'false');
    await assertActions(425);

    const input = dialog.getByRole('textbox', { name: field, exact: true });
    await input.fill('Draft kept while typing');
    await page.evaluate(() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 250 });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await expect(viewport).toHaveAttribute('data-keyboard-open', 'true');
    await assertActions(250);
    await expect(input).toBeFocused();
    await cancel.tap();
    // Transaction drafts require explicit confirmation, including with a keyboard open.
    if (kind === 'Transaction') {
      const discard = dialog.getByRole('button', { name: 'Discard changes', exact: true });
      await expect(discard).toBeInViewport();
      await discard.tap();
    }
    await expect(dialog).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

for (const [width, theme] of [[320, 'light'], [430, 'dark']]) {
  test(`record surfaces remain consistent across mobile modules at ${width} ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 680 : 932 });
    const errors = await seedGuest(page, { theme });
    await page.addInitScript(() => localStorage.setItem('dn_guest_tasks', JSON.stringify([
      { id: 'surface-task', title: 'Check shared card surface', status: 'in-progress', dueDate: '2026-12-20' },
    ])));
    let material;
    for (const [route, selector] of [
      ['/events', '.dn-v2-moment-card'],
      ['/activities', '.event-activity-card.dn-v2-activity-card'],
      ['/tasks', '.dn-independent-task-row'],
      ['/financials/transactions', '.dn-transaction-card.dn-v2-transaction-card'],
    ]) {
      await page.goto(route);
      const card = page.locator(selector).first();
      await expect(card).toBeVisible();
      const style = await card.evaluate(el => {
        const css = getComputedStyle(el);
        const bounds = el.getBoundingClientRect();
        return { background: css.backgroundImage, radius: css.borderTopLeftRadius,
          edge: css.boxShadow, fits: bounds.left >= -1 && bounds.right <= innerWidth + 1 };
      });
      expect(style.fits, route).toBe(true);
      expect(style.radius, route).toBe('14px');
      expect(style.background, route).toContain('linear-gradient');
      expect(style.edge, route).toContain('inset');
      if (material) expect(style, route).toEqual(material);
      else material = style;
    }
    expect(errors).toEqual([]);
  });
}

for (const [width, theme] of [[320, 'light'], [430, 'dark']]) {
  test(`mobile header targets and form label contrast at ${width} ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 680 : 932 });
    const errors = await seedGuest(page, { theme });
    await page.goto('/dashboard');
    for (const button of [page.getByRole('button', { name: 'Open profile and account menu' }),
      page.getByRole('button', { name: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode' })]) {
      await expect(button).toBeVisible();
      const b = await button.boundingBox();
      expect(b.width).toBeGreaterThanOrEqual(43.5);
      expect(b.height).toBeGreaterThanOrEqual(43.5);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(width + 1);
    }
    await page.getByRole('button', { name: 'Open quick create menu' }).tap();
    await page.getByRole('button', { name: 'Task', exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: 'New Task', exact: true });
    const title = dialog.getByRole('textbox', { name: 'Task title' });
    await expect(title).toBeVisible();
    // Compare the actual computed label ink against the opaque sheet base.
    // This is a targeted check, not certification of every translucent surface.
    const ratio = await title.evaluate(el => {
      const rgb = s => s.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
      const luminance = c => c.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [.2126,.7152,.0722][i], 0);
      const foreground = luminance(rgb(getComputedStyle(el.closest('label')).color));
      const background = luminance(rgb(getComputedStyle(el.closest('[role="dialog"]')).backgroundColor));
      return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).tap();
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
