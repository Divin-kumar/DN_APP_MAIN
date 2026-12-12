import { test, expect } from '@playwright/test';
import { fixtureMoments, seedGuest } from './fixtures.js';

const consumers = [
  { route: '/events', fields: ['Moment name', 'Moment type', 'Event date', 'Time', 'Status', 'Visibility'], text: 'Moment name', date: 'Event date' },
  { route: '/activities', fields: ['Activity name', 'Date', 'Time', 'Status', 'Priority', 'Moment', 'Moment type', 'Moment visibility'], text: 'Activity name', date: 'Date', linked: 'Moment' },
  { route: '/events/moment-one/activities', fields: ['Activity name', 'Date', 'Time', 'Status', 'Priority'], text: 'Activity name', date: 'Date' },
  { route: '/financials', fields: ['Title', 'Type', 'Category', 'Payment method', 'Amount', 'Date', 'Time', 'Moment', 'Activity'], text: 'Title', date: 'Date', linked: 'Moment' },
  { route: '/events/moment-one/transactions', fields: ['Title', 'Type', 'Category', 'Payment method', 'Amount', 'Date', 'Time', 'Activity'], text: 'Title', date: 'Date', linked: 'Activity' },
];

async function select(page, name, label) {
  await page.getByRole('combobox', { name, exact: true }).last().click();
  const search = page.locator('.dropdown-menu-portal input[type="search"]');
  if (await search.count()) await search.fill(label);
  await page.getByRole('option', { name: label, exact: true }).click();
}

async function assertReadableRule(page, row) {
  await row.scrollIntoViewIfNeeded();
  const measured = await row.evaluate((node) => {
    const rect = (item) => {
      const r = item.getBoundingClientRect();
      return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height };
    };
    const [field, comparison, value, remove] = [...node.children].map(rect);
    return { field, comparison, value, remove, rule:rect(node), pageWidth:document.documentElement.scrollWidth };
  });
  const { field, comparison, value, remove, rule } = measured;
  expect(Math.abs(field.top - comparison.top)).toBeLessThanOrEqual(5);
  expect(Math.abs(comparison.top - value.top)).toBeLessThanOrEqual(5);
  expect(field.right).toBeLessThanOrEqual(comparison.left + 2);
  expect(comparison.right).toBeLessThanOrEqual(value.left + 2);
  expect(value.right).toBeLessThanOrEqual(remove.left + 2);
  expect(remove.left).toBeGreaterThanOrEqual(rule.left - 1);
  expect(remove.right).toBeLessThanOrEqual(rule.right + 1);
  expect(remove.width).toBeGreaterThanOrEqual(43.9);
  expect(remove.height).toBeGreaterThanOrEqual(43.9);
  expect(rule.height).toBeGreaterThanOrEqual(44);
  expect(rule.height).toBeLessThanOrEqual(220);
  const panel = await page.locator('.dn-refine-sheet').boundingBox();
  expect(panel.height).toBeLessThanOrEqual(Math.min(800, page.viewportSize().height * .9));
  expect(measured.pageWidth).toBeLessThanOrEqual(page.viewportSize().width + 1);
}

for (const width of [320, 390]) {
  test(`all five lists offer friendly filters and readable single-row mobile rules at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    const moments = fixtureMoments();
    moments[0].metadata = { rawTable: { privateInternalId: 'private-metadata-value' } };
    moments[0].activities[0].metadata = { rawTable: { privateInternalId: 'private-activity-value' } };
    const errors = await seedGuest(page, { moments });
    await page.goto('/events');
    const original = await page.evaluate(() => ['dn_guest_eventGroups', 'dn_guest_incomes', 'dn_guest_expenses'].map((key) => localStorage.getItem(key)));

    for (const consumer of consumers) {
      await test.step(consumer.route, async () => {
        await page.goto(consumer.route);
        await page.getByRole('button', { name: /^Refine(?: \d|$)/ }).click();
        const clear = page.getByRole('button', { name: 'Clear all', exact: true });
        if (await clear.count()) await clear.click();
        await page.getByRole('button', { name: 'Add filter', exact: true }).first().click();
        await page.getByRole('combobox', { name: 'Filter by', exact: true }).click();
        const labels = await page.getByRole('option').allTextContents();
        expect([...labels].sort()).toEqual([...consumer.fields].sort());
        expect(labels.join(' ')).not.toMatch(/metadata|internal|firestore|createdat|eventid|activityid|\[\]| · /i);
        await page.keyboard.press('Escape');

        await select(page, 'Filter by', consumer.text);
        await page.getByRole('combobox', { name: 'Comparison', exact: true }).click();
        expect(await page.getByRole('option').allTextContents()).toEqual(['Contains', 'Is', 'Is not']);
        await page.getByRole('option', { name: 'Contains', exact: true }).click();
        await page.getByRole('textbox', { name: `Value for ${consumer.text}`, exact: true }).fill('plan');
        const row = page.locator('.dn-condition-rule').first();
        await assertReadableRule(page, row);

        if (consumer.linked) {
          await select(page, 'Filter by', consumer.linked);
          await page.getByRole('combobox', { name: `Value for ${consumer.linked}`, exact: true }).click();
          const values = await page.getByRole('option').allTextContents();
          expect(values.join(' ')).not.toMatch(/moment-one|moment-two|private-|rawTable/);
          const label = consumer.linked === 'Moment' ? moments[0].name : moments[0].activities[0].title;
          await page.getByRole('option', { name: label, exact: true }).click();
          await expect(page.getByRole('combobox', { name: `Value for ${consumer.linked}`, exact: true })).toContainText(label);
          await assertReadableRule(page, row);
          await expect(page.getByRole('dialog').getByRole('status')).toBeVisible(); // Draft count, no applied chip yet.
        }

        await select(page, 'Filter by', consumer.date);
        await page.getByRole('combobox', { name: 'Comparison', exact: true }).click();
        expect(await page.getByRole('option').allTextContents()).toEqual(['On', 'Before', 'After', 'Custom range', 'Today', 'This week', 'This month']);
        await page.getByRole('option', { name: 'On', exact: true }).click();
        await select(page, 'Comparison', 'Custom range');
        await page.getByLabel(`From ${consumer.date}`, { exact: true }).fill('2026-10-01');
        await page.getByLabel(`To ${consumer.date}`, { exact: true }).fill('2026-10-31');
        await assertReadableRule(page, row);
        const from = await row.getByLabel(`From ${consumer.date}`, { exact: true }).boundingBox();
        const to = await row.getByLabel(`To ${consumer.date}`, { exact: true }).boundingBox();
        expect(Math.abs(from.y - to.y)).toBeLessThanOrEqual(1);
        expect(from.x + from.width).toBeLessThanOrEqual(to.x + 1);
      });
    }

    expect(await page.evaluate(() => ['dn_guest_eventGroups', 'dn_guest_incomes', 'dn_guest_expenses'].map((key) => localStorage.getItem(key)))).toEqual(original);
    expect(errors).toEqual([]);
  });
}

test('friendly status and transaction type choices use readable labels while storing the existing values', async ({ page }) => {
  await seedGuest(page);
  await page.goto('/activities');
  await page.getByRole('button', { name: /^Refine(?: \d|$)/ }).click();
  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await page.getByRole('button', { name: 'Add filter', exact: true }).click();
  await select(page, 'Filter by', 'Status');
  await select(page, 'Value for Status', 'In progress');
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await expect(page.locator('.event-activity-card')).toHaveCount(2);
  await expect(page.locator('.dn-condition-chip').filter({ hasText: 'In progress' })).toHaveCount(1);
  const storedStatus = await page.evaluate(() => JSON.parse(localStorage.getItem('dn_list_state_guest_conditions%3Aactivities')).group.children[0].value);
  expect(storedStatus).toBe('in-progress');

  await page.goto('/financials');
  await page.getByRole('button', { name: /^Refine(?: \d|$)/ }).click();
  await page.getByRole('button', { name: 'Add filter', exact: true }).click();
  await select(page, 'Filter by', 'Type');
  await select(page, 'Value for Type', 'Expense');
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await expect(page.locator('.dn-transaction-copy strong', { hasText: 'Trip fund' })).toHaveCount(0);
  await expect(page.locator('.dn-condition-chip').filter({ hasText: 'Expense' })).toHaveCount(1);
  const storedType = await page.evaluate(() => JSON.parse(localStorage.getItem('dn_list_state_guest_conditions%3Atransactions')).group.children[0].value);
  expect(storedType).toBe('expense');
});

const noTextFocus = async (page) => {
  expect(await page.evaluate(() => Boolean(document.activeElement?.matches('input, textarea, [contenteditable="true"]')))).toBe(false);
  expect(await page.evaluate(() => window.__dnTextFocusCount)).toBe(0);
};

for (const inputMode of ['mouse', 'touch']) {
  test.describe(`${inputMode} dropdown opening`, () => {
    test.use({ hasTouch: inputMode === 'touch' });
    test('filter controls on all five lists open without text focus; explicit search and keyboard choices remain available', async ({ page }) => {
      test.setTimeout(90_000);
      const press = (locator) => inputMode === 'touch' ? locator.tap() : locator.click();
      const moments = [...fixtureMoments(), ...Array.from({ length: 20 }, (_, index) => ({ id: `extra-${index}`, name: `Extra plan ${index}`,
        type: 'Personal', date: '2026-10-26', activities: [{ id: `extra-task-${index}`, title: `Extra task ${index}`, date: '2026-10-26' }] }))];
      const errors = await seedGuest(page, { moments });
      await page.addInitScript(() => {
        window.__dnTextFocusCount = 0;
        document.addEventListener('focusin', (event) => {
          if (event.target.matches('input, textarea, [contenteditable="true"]')) window.__dnTextFocusCount += 1;
        });
      });
      for (const consumer of consumers) {
        await test.step(consumer.route, async () => {
          await page.goto(consumer.route);
          await press(page.getByRole('button', { name: /^Refine(?: \d|$)/ }));
          await noTextFocus(page);
          const clear = page.getByRole('button', { name: 'Clear all', exact: true });
          if (await clear.count()) await press(clear);
          await press(page.getByRole('button', { name: 'Add filter', exact: true }).first());
          const field = page.getByRole('combobox', { name: 'Filter by', exact: true });
          await press(field);
          await noTextFocus(page);
          await expect(page.getByRole('searchbox', { name: 'Search filters', exact: true })).toHaveCount(0);
          const choice = consumer.linked || (consumer.text === 'Title' ? 'Type' : 'Status');
          await press(page.getByRole('option', { name: choice, exact: true }));
          const comparison = page.getByRole('combobox', { name: 'Comparison', exact: true });
          await press(comparison);
          await noTextFocus(page);
          expect(await page.getByRole('option').allTextContents()).toEqual(['Is', 'Is not']);
          await press(page.getByRole('option', { name: 'Is', exact: true }));
          await press(page.getByRole('combobox', { name: `Value for ${choice}`, exact: true }));
          await noTextFocus(page);
          const sheet = page.locator('.dn-refine-sheet');
          await expect(sheet).toBeVisible();
          await press(page.getByRole('option').first());
          const options = sheet.locator('.dn-refine-sort-chips > button');
          await expect(options.first()).toBeVisible();
          await press(options.nth(1));
          await noTextFocus(page);
          await press(options.first());
          await noTextFocus(page);
          await expect(page.getByRole('button', { name: /Save filter|Add filter group/ })).toHaveCount(0);
          await expect(page.getByRole('tab', { name: /Saved|Recent|Favorites/ })).toHaveCount(0);
        });
      }

      await page.goto('/activities');
      await press(page.getByRole('button', { name: /^Refine(?: \d|$)/ }));
      await press(page.getByRole('button', { name: 'Clear all', exact: true }));
      await press(page.getByRole('button', { name: 'Add filter', exact: true }));
      const field = page.getByRole('combobox', { name: 'Filter by', exact: true });
      await field.focus();
      await page.keyboard.type('Status'); await page.keyboard.press('Enter');
      await expect(field).toContainText('Status');
      await noTextFocus(page);
      await press(field); await press(page.getByRole('option', { name: 'Moment', exact: true }));
      const value = page.getByRole('combobox', { name: 'Value for Moment', exact: true });
      await press(value);
      const search = page.getByRole('searchbox', { name: 'Search options', exact: true });
      await expect(search).toBeVisible(); await expect(search).not.toBeFocused();
      await noTextFocus(page);
      await press(search); await expect(search).toBeFocused();
      await search.fill('Extra plan 17');
      await page.keyboard.press('Enter');
      await expect(value).toContainText('Extra plan 17');
      await expect(page.getByRole('dialog').getByRole('status')).toContainText('1 matching activities');
      // Still a draft: visible cards cannot update until the action is committed.
      await value.focus(); await page.keyboard.press('Space');
      await page.keyboard.type('Extra plan 18'); await page.keyboard.press('Backspace');
      await page.keyboard.type('8'); await page.keyboard.press('Enter');
      await expect(value).toContainText('Extra plan 18');
      await expect(value).toBeFocused();
      await page.getByRole('button', { name: 'Show results', exact: true }).click();
      await expect(page.locator('.event-activity-card')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}

test('many phone filters stay inside a scrollable bottom sheet with its final actions reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seedGuest(page); await page.goto('/financials');
  await page.getByRole('button', { name: /^Refine(?: \d|$)/ }).click();
  const add = page.getByRole('button', { name: 'Add filter', exact: true });
  for (let index = 0; index < 12; index += 1) await add.click();
  const panel = page.locator('.dn-refine-sheet');
  expect((await panel.boundingBox()).height).toBeLessThanOrEqual(640 * .9);
  await expect(page.locator('.dn-condition-rule')).toHaveCount(12);
  await page.locator('.dn-condition-rule').last().getByRole('button', { name: 'Remove filter', exact: true }).click();
  await expect(page.locator('.dn-condition-rule')).toHaveCount(11);
  await page.getByRole('button', { name: 'Clear all', exact: true }).click();
  await expect(page.locator('.dn-condition-rule')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const width of [320, 390, 768, 1440]) {
  test(`configuration conditions stack row by row at ${width}px with vertical scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    const errors = await seedGuest(page);
    await page.goto('/financials');
    await page.getByRole('button', { name: /^Refine(?: \d|$)/ }).click();
    for (let index = 0; index < 6; index += 1) await page.getByRole('button', { name: 'Add filter', exact: true }).click();
    const stack = page.locator('.dn-condition-children').first();
    await expect(page.locator('.dn-condition-rule')).toHaveCount(6);
    const metrics = await stack.evaluate(element => ({
      scrollWidth:element.scrollWidth,clientWidth:element.clientWidth,scrollHeight:element.scrollHeight,clientHeight:element.clientHeight,top:element.scrollTop,
      rows:[...element.children].map(child=>{const r=child.getBoundingClientRect();return {x:r.x,y:r.y,height:r.height};}),
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth+1);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    for(let i=1;i<metrics.rows.length;i++){
      expect(metrics.rows[i].x).toBe(metrics.rows[0].x);
      expect(metrics.rows[i].y).toBeGreaterThanOrEqual(metrics.rows[i-1].y+metrics.rows[i-1].height);
    }
    expect(metrics.top).toBeGreaterThan(0);
    await stack.focus();await page.keyboard.press('ArrowUp');
    await expect.poll(()=>stack.evaluate(e=>e.scrollTop)).toBeLessThan(metrics.top);
    await expect(page.getByRole('button',{name:'Previous filter conditions'})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Next filter conditions'})).toHaveCount(0);
    const panel=page.locator('.dn-refine-sheet');
    if(width<=390)expect((await panel.boundingBox()).height).toBeLessThanOrEqual(740*.9);
    await page.locator('.dn-condition-rule').last().getByRole('button',{name:'Remove filter',exact:true}).click();
    await expect(page.locator('.dn-condition-rule')).toHaveCount(5);
    await page.getByRole('button',{name:'Clear all',exact:true}).click();await expect(stack).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
  });
}

for (const width of [320, 390, 1280]) {
  test(`applied filters stay compact with +N access, independent editing and removal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    const errors = await seedGuest(page);
    await page.addInitScript(() => {
      if (localStorage.getItem('dn_e2e_applied_filter_seeded')) return;
      const group = { id: 'root', kind: 'group', join: 'AND', children: Array.from({ length: 8 }, (_, index) => ({
        id: `existing-${index}`, kind: 'rule', field: 'name', operator: 'contains',
        value: `Detailed saved condition ${index} with a long name that must remain readable. `.repeat(3),
      })) };
      localStorage.setItem('dn_list_state_guest_conditions%3Atransactions', JSON.stringify({ group, migrationVersion: 1 }));
      localStorage.setItem('dn_e2e_applied_filter_seeded', 'true');
    });
    await page.goto('/financials');
    const original = await page.evaluate(() => ['dn_guest_incomes', 'dn_guest_expenses'].map((key) => localStorage.getItem(key)));
    const chips = page.getByRole('region', { name: 'Active filters' });
    const compactCount = width < 440 ? 1 : 2;
    await expect(chips.locator('.dn-condition-chip')).toHaveCount(compactCount);
    const overflow = page.getByRole('button', { name: `Show ${8 - compactCount} more active filters` });
    await expect(overflow).toBeVisible();
    const disclosure = await overflow.evaluate((button) => {
      const outer = button.closest('.dn-condition-chips').getBoundingClientRect();
      const inner = button.getBoundingClientRect();
      return { left: inner.left, right: inner.right, railLeft: outer.left, railRight: outer.right };
    });
    expect(disclosure.left).toBeGreaterThanOrEqual(disclosure.railLeft - 1);
    expect(disclosure.right).toBeLessThanOrEqual(disclosure.railRight + 1);
    const geometry = await chips.evaluate((element) => {
      const rail = element.querySelector('.dn-condition-chip-rail').getBoundingClientRect();
      const more = element.querySelector('.dn-condition-more').getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      return { railRight:rail.right, moreLeft:more.left, sameRow:Math.abs(rail.top-more.top),
        moreRight:more.right, right:bounds.right, height:bounds.height };
    });
    expect(geometry.railRight).toBeLessThanOrEqual(geometry.moreLeft + 2);
    expect(geometry.sameRow).toBeLessThanOrEqual(5);
    expect(geometry.moreRight).toBeLessThanOrEqual(geometry.right + 1);
    expect(geometry.height).toBeGreaterThanOrEqual(44);
    expect(geometry.height).toBeLessThanOrEqual(60);
    if (compactCount === 1) {
      const remove = await chips.getByRole('button', { name: /^Remove filter/ }).boundingBox();
      expect(remove.x + remove.width).toBeLessThanOrEqual(geometry.railRight + 1);
    }
    await overflow.click();
    await expect(chips.locator('.dn-condition-chip')).toHaveCount(8);
    await chips.getByRole('button', { name: 'Show fewer active filters' }).click();
    await expect(chips.locator('.dn-condition-chip')).toHaveCount(compactCount);

    const first = chips.locator('.dn-condition-chip').first();
    await first.getByRole('button', { name: 'Change Title filter', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Change Title filter', exact: true });
    await expect(editor.getByRole('textbox', { name: 'Value for Title', exact: true })).toHaveValue(/Detailed saved condition 0/);
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(chips.locator('.dn-condition-chip')).toHaveCount(compactCount);
    await chips.locator('.dn-condition-chip').last().getByRole('button', { name: /^Remove filter/ }).click();
    await expect(chips.locator('.dn-condition-chip')).toHaveCount(compactCount);
    await expect(page.getByRole('button', { name: `Show ${7 - compactCount} more active filters` })).toBeVisible();
    await page.reload();
    await expect(page.locator('.dn-condition-chip')).toHaveCount(compactCount);
    await expect(page.getByRole('button', { name: `Show ${7 - compactCount} more active filters` })).toBeVisible();
    expect(await page.evaluate(() => ['dn_guest_incomes', 'dn_guest_expenses'].map((key) => localStorage.getItem(key)))).toEqual(original);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
