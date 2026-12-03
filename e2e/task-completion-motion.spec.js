import { expect, test } from '@playwright/test';
import { calendarDate, seedGuest } from './fixtures.js';

async function openTasks(page, theme) {
  const errors = await seedGuest(page, { theme });
  const tasks = Array.from({ length: 26 }, (_, index) => ({
    id: `task-${index}`, title: `Reading task ${index}`, dueDate: calendarDate(index + 1),
    status: index < 20 ? 'in-progress' : 'completed',
    updatedAt: '2026-10-20T12:00:00.000Z',
  }));
  await page.addInitScript((records) => {
    if (!localStorage.getItem('dn_guest_tasks')) {
      localStorage.setItem('dn_guest_tasks', JSON.stringify(records));
      localStorage.setItem('dn_list_state_guest_tasks', JSON.stringify({ field: 'status', direction: 'asc' }));
    }
    window.__taskRowAnimations = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (this.matches('.dn-independent-task-row')) {
        window.__taskRowAnimations.push({ id: this.dataset.taskId, from: keyframes[0].transform });
      }
      return animate.call(this, keyframes, options);
    };
  }, tasks);
  await page.goto('/tasks');
  await expect(page.locator('.dn-task-list [data-task-id]')).toHaveCount(tasks.length);
  return errors;
}

const row = (page, index) => page.locator(`[data-task-id="task-${index}"]`);
const scrollTop = (page) => page.locator('main.dn-content').evaluate((node) => node.scrollTop);
const top = (item) => item.evaluate((node) => node.getBoundingClientRect().top);
async function centerTask(item) {
  await item.evaluate((element) => {
    const viewport = element.closest('main.dn-content');
    viewport.scrollTop += element.getBoundingClientRect().top - viewport.getBoundingClientRect().top - viewport.clientHeight * 0.4;
  });
}
async function markDone(page, item) {
  await item.focus();
  await item.press('Enter');
  const done = page.getByRole('menuitem', { name: 'Done', exact: true });
  await expect(done).toBeFocused();
  await done.press('Enter');
}

for (const { width, height, theme, reduced } of [
  { width: 390, height: 844, theme: 'light', reduced: false },
  { width: 320, height: 740, theme: 'dark', reduced: true },
]) {
  test(`Done settles the sorted row and keeps the viewport at ${width}px ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const errors = await openTasks(page, theme);
    const target = row(page, 18);
    const neighbor = row(page, 17);
    const targetCheck = target.locator('.dn-completion-check');
    const historical = row(page, 20).locator('.dn-completion-check');
    await expect(historical).toHaveCount(1);
    await expect(historical).not.toHaveClass(/is-just-completed/);
    await centerTask(target);
    const before = await scrollTop(page);
    const neighborTop = await top(neighbor);

    await markDone(page, target);
    await expect(target.getByRole('img', { name: 'Completed' })).toBeVisible();
    await expect(targetCheck).toHaveCSS('animation-name', reduced ? 'none' : 'dn-completion-tick-in');
    const order = await page.locator('.dn-task-list [data-task-id]').evaluateAll((rows) => rows.map((item) => item.dataset.taskId));
    expect(order.indexOf('task-19')).toBeLessThan(order.indexOf('task-18'));
    expect(order.indexOf('task-18')).toBeLessThan(order.indexOf('task-20'));
    expect(Math.abs(await scrollTop(page) - before)).toBeLessThanOrEqual(1);
    expect(Math.abs(await top(neighbor) - neighborTop)).toBeLessThanOrEqual(1);
    await expect(target).toBeFocused();
    const motions = await page.evaluate(() => window.__taskRowAnimations);
    if (reduced) expect(motions).toEqual([]);
    else expect(motions.map(({ id }) => id)).toEqual(expect.arrayContaining(['task-18', 'task-19']));
    await expect(targetCheck).not.toHaveClass(/is-just-completed/);
    await expect(historical).not.toHaveClass(/is-just-completed/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dn_guest_tasks')).find((task) => task.id === 'task-18').status))
      .toBe('completed');
    expect(errors).toEqual([]);
  });
}

test('Done in the In progress view confirms completion and focuses the next row without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openTasks(page, 'dark');
  await page.getByRole('group', { name: 'Filter Tasks by status' }).getByRole('button', { name: /In progress/ }).click();
  const target = row(page, 11);
  await centerTask(target);
  const before = await scrollTop(page);

  await markDone(page, target);
  await expect(target).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Task completed' })).toBeVisible();
  await expect(row(page, 12)).toBeFocused();
  expect(Math.abs(await scrollTop(page) - before)).toBeLessThanOrEqual(1);
  await expect(page.getByRole('group', { name: 'Filter Tasks by status' }).getByRole('button', { name: /In progress/ }))
    .toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a rejected Done action leaves the row still and shows the existing error', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openTasks(page, 'light');
  const target = row(page, 11);
  await centerTask(target);
  const before = await scrollTop(page);
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem('dn_guest_tasks'));
    records.find((task) => task.id === 'task-11').updatedAt = '2026-10-20T13:00:00.000Z';
    localStorage.setItem('dn_guest_tasks', JSON.stringify(records));
  });

  await markDone(page, target);
  await expect(page.getByRole('alert')).toContainText(/Task changed/);
  await expect(target.locator('.dn-completion-check')).toHaveCount(0);
  expect(await page.evaluate(() => window.__taskRowAnimations)).toEqual([]);
  expect(Math.abs(await scrollTop(page) - before)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
