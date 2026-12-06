import { type Locator, type Page, expect, test } from '@playwright/test';

// A pinned date and no simulated delay keep every run the same.
const DEMO = '/?today=2026-12-06&speed=0&store=0';

const current = (page: Page) => page.locator('.strata-crumb-current');
const railViewport = (page: Page) => page.locator('.strata-rail-viewport');
const activeRow = (page: Page) => page.locator('.strata-rail-row[data-active="true"]');
const rangeControl = (page: Page) => page.getByRole('radiogroup', { name: 'Range' });
const levelControl = (page: Page) => page.getByRole('radiogroup', { name: 'Level' });
const block = (page: Page, id: string) => page.locator(`.strata-block[data-period^="${id}"]`);

async function open(page: Page, url = DEMO) {
  await page.goto(url);
  await expect(page.locator('.strata-reading h2')).not.toHaveClass(/strata-pending-title/);
}

/** A point on the active row, where the reader would put a pointer. */
async function railPoint(page: Page, across = 0.5) {
  const box = (await railViewport(page).boundingBox())!;
  return { x: box.x + box.width * across, y: box.y + box.height - 24 };
}

/** Turns the wheel over the rail until `done` holds. Positive `deltaY` zooms out. */
async function wheelUntil(page: Page, deltaY: number, done: () => Promise<boolean>) {
  const { x, y } = await railPoint(page, 0.9);
  await page.mouse.move(x, y);
  for (let turn = 0; turn < 80 && !(await done()); turn += 1) {
    await page.mouse.wheel(0, deltaY);
    await page.waitForTimeout(16);
  }
  expect(await done()).toBe(true);
}

const levelIs = (page: Page, level: string) => async () => (await activeRow(page).getAttribute('data-level')) === level;
const left = async (locator: Locator) => (await locator.boundingBox())!.x;

test.describe('the page', () => {
  test('is the component alone, filling the viewport without page scroll', async ({ page }) => {
    await open(page);
    const facts = await page.evaluate(() => {
      const root = document.getElementById('root')!;
      const strata = root.querySelector('.strata')!.getBoundingClientRect();
      return {
        children: root.children.length,
        pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
        fills: strata.width === window.innerWidth && strata.height === window.innerHeight,
        chrome: document.querySelectorAll('header, footer, form[action], [role="banner"]').length,
      };
    });
    expect(facts).toEqual({ children: 1, pageScrolls: false, fills: true, chrome: 0 });
  });

  test('opens on one year, by calendar, at the month in progress', async ({ page }) => {
    await open(page);
    await expect(rangeControl(page).getByRole('radio', { name: '1 year' })).toBeChecked();
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeChecked();
    await expect(current(page)).toHaveText('December 2026');
    await expect(page.locator('.strata-chip')).toContainText('In progress, through 6 Dec 2026');
    for (const [level, count] of [['month', 12], ['quarter', 4], ['half', 2], ['year', 1]] as const) {
      await expect(page.locator(`.strata-rail-row[data-level="${level}"] .strata-block`)).toHaveCount(count);
    }
    await expect(page.locator('.strata-rail-row[data-level="quarter"] .strata-block').first()).toContainText('Q1');
  });

  test('gives each period a summary of 150 to 200 words that scrolls inside the stage', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await open(page);
    const words = (await page.locator('.strata-reading > p').allInnerTexts()).join(' ').split(/\s+/).filter(Boolean);
    expect(words.length).toBeGreaterThanOrEqual(150);
    expect(words.length).toBeLessThanOrEqual(200);
    const stage = await page.locator('.strata-stage').evaluate((element) => ({
      scrolls: element.scrollHeight > element.clientHeight,
      overflow: getComputedStyle(element).overflowY,
    }));
    expect(stage).toEqual({ scrolls: true, overflow: 'auto' });
  });
});

test.describe('the rail', () => {
  test('pans when dragged, and the drag does not select what it started on', async ({ page }) => {
    await open(page);
    await rangeControl(page).getByRole('radio', { name: '2 years' }).check();
    const months = page.locator('.strata-rail-row[data-level="month"] .strata-block');
    await expect(months).not.toHaveCount(12);
    await expect(current(page)).toHaveText('December 2026');
    const earliest = await months.first().getAttribute('data-period');

    const marker = block(page, 'month:2026-08');
    const before = await left(marker);
    const { x, y } = await railPoint(page, 0.4);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 6 });
    await page.mouse.move(x + 260, y, { steps: 6 });
    await expect(railViewport(page)).toHaveAttribute('data-dragging', 'true');
    await page.waitForTimeout(200); // rest before letting go, so nothing is flung
    await page.mouse.up();

    expect((await left(marker)) - before).toBeCloseTo(260, 0);
    await expect(current(page)).toHaveText('December 2026');
    // Earlier months have come into view.
    expect(await months.first().getAttribute('data-period')).not.toBe(earliest);
  });

  test('changes level as it zooms out and comes back to the same month zooming in', async ({ page }) => {
    await open(page);
    const seen: string[] = [];
    for (const level of ['quarter', 'half', 'year']) {
      await wheelUntil(page, 90, levelIs(page, level));
      seen.push((await current(page).innerText()).trim());
    }
    expect(seen).toEqual(['Q4 2026', 'H2 2026', '2026']);
    await expect(page.locator('.strata-reading h2')).toBeVisible();
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeChecked();
    await expect(levelControl(page).locator('[data-current]')).toContainText('Year');

    await wheelUntil(page, -90, levelIs(page, 'month'));
    await expect(current(page)).toHaveText('December 2026');
  });

  test('zooms with a trackpad pinch and with the keyboard', async ({ page }) => {
    await open(page);
    const { x, y } = await railPoint(page, 0.9);
    await page.mouse.move(x, y);
    // A trackpad pinch arrives as a wheel event with the control key down.
    await page.keyboard.down('Control');
    for (let turn = 0; turn < 40 && !(await levelIs(page, 'quarter')()); turn += 1) await page.mouse.wheel(0, 12);
    await page.keyboard.up('Control');
    await expect(current(page)).toHaveText('Q4 2026');

    await block(page, 'quarter:2026-10').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(current(page)).toHaveText('Q3 2026');
    await page.keyboard.press('ArrowUp');
    await expect(current(page)).toHaveText('H2 2026');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(current(page)).toHaveText('August 2026');
    await expect(page.locator('.strata-block[aria-current="true"]')).toBeFocused();
  });

  test('holds a pinned level while zooming, and Auto keeps the level it was on', async ({ page }) => {
    await open(page);
    await levelControl(page).getByRole('radio', { name: 'Quarter' }).check();
    await expect(current(page)).toHaveText('Q4 2026');
    await expect(railViewport(page)).toHaveAttribute('data-pinned', 'true');

    const quarter = block(page, 'quarter:2026-10');
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    await expect(activeRow(page)).toHaveAttribute('data-flat', 'true'); // the rows have settled
    const fitted = (await quarter.boundingBox())!.width;

    const { x, y } = await railPoint(page, 0.5);
    await page.mouse.move(x, y);
    for (let turn = 0; turn < 12; turn += 1) await page.mouse.wheel(0, -120);
    expect((await quarter.boundingBox())!.width).toBeGreaterThan(fitted * 2);
    for (let turn = 0; turn < 40; turn += 1) await page.mouse.wheel(0, 120);
    // Zooming all the way out only brings the rail back to fit. The level never moved.
    expect((await quarter.boundingBox())!.width).toBeCloseTo(fitted, 0);
    await expect(activeRow(page)).toHaveAttribute('data-level', 'quarter');
    await expect(current(page)).toHaveText('Q4 2026');

    await levelControl(page).getByRole('radio', { name: 'Auto' }).check();
    await expect(railViewport(page)).not.toHaveAttribute('data-pinned', 'true');
    await expect(current(page)).toHaveText('Q4 2026');
    await wheelUntil(page, 90, levelIs(page, 'half'));
  });

  test('draws its levels in depth, with real text, and flat when asked', async ({ page }) => {
    await open(page);
    const transforms = () =>
      page.locator('.strata-rail-row').evaluateAll((rows) =>
        rows.map((row) => ({ level: (row as HTMLElement).dataset.level, transform: getComputedStyle(row).transform })),
      );
    const deep = await transforms();
    expect(deep.find((row) => row.level === 'month')!.transform).toBe('none');
    for (const row of deep.filter((entry) => entry.level !== 'month')) expect(row.transform).toMatch(/^matrix3d/);

    // Labels are text in the document: they can be selected and read.
    const selected = await page.locator('.strata-rail-row[data-level="year"] .strata-block-label').evaluate((label) => {
      const selection = window.getSelection()!;
      selection.selectAllChildren(label);
      return selection.toString();
    });
    expect(selected).toContain('2026');
    expect(await page.locator('.strata-rail canvas').count()).toBe(0);

    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('switch', { name: /Depth on the timeline/ }).uncheck();
    await expect(page.locator('.strata')).toHaveAttribute('data-depth', 'off');
    for (const row of await transforms()) expect(row.transform).toBe('none');
  });

  test('is flat for a reader who prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await expect(page.locator('.strata')).toHaveAttribute('data-depth', 'off');
    const transforms = await page
      .locator('.strata-rail-row')
      .evaluateAll((rows) => rows.map((row) => getComputedStyle(row).transform));
    expect(new Set(transforms)).toEqual(new Set(['none']));
    await levelControl(page).getByRole('radio', { name: 'Year', exact: true }).check();
    await expect(current(page)).toHaveText('2026');
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test('pinching with two fingers changes level, and a tap selects', async ({ page }) => {
    await open(page);
    const { y } = await railPoint(page);
    const client = await page.context().newCDPSession(page);
    const touch = (type: string, points: number[]) =>
      client.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: points.map((x, id) => ({ x, y, id })),
      });

    await touch('touchStart', [300, 900]);
    for (let step = 1; step <= 20 && !(await levelIs(page, 'year')()); step += 1) {
      await touch('touchMove', [300 + step * 14, 900 - step * 14]);
    }
    await touch('touchEnd', []);
    await expect(activeRow(page)).toHaveAttribute('data-level', 'year');
    await expect(current(page)).toHaveText('2026');

    await page.locator('.strata-rail-row[data-level="half"] .strata-block').first().tap();
    await expect(current(page)).toHaveText('H1 2026');
  });

  test('gives every control a target of at least 44 pixels', async ({ page }) => {
    await open(page);
    const small = await page
      .locator('.strata-controls :is(.strata-segment input, button), .strata-trail button')
      .evaluateAll((controls) =>
        controls
          .map((control) => control.getBoundingClientRect())
          .filter((box) => box.width > 0 && (box.width < 44 || box.height < 44))
          .map((box) => `${Math.round(box.width)}x${Math.round(box.height)}`),
      );
    expect(small).toEqual([]);
  });
});

test.describe('ranges', () => {
  test('each preset rebuilds the hierarchy and its summaries', async ({ page }) => {
    await open(page);
    const count = (level: string) => page.locator(`.strata-rail-row[data-level="${level}"] .strata-block`);

    await rangeControl(page).getByRole('radio', { name: '3 months' }).check();
    await expect(page.locator('.strata-rail-row')).toHaveCount(2);
    await expect(count('month')).toHaveCount(3);
    await expect(count('quarter')).toHaveCount(1);
    await expect(levelControl(page).getByRole('radio', { name: 'Year', exact: true })).toBeDisabled();

    await rangeControl(page).getByRole('radio', { name: '6 months' }).check();
    await expect(page.locator('.strata-rail-row')).toHaveCount(3);
    await expect(count('month')).toHaveCount(6);

    await rangeControl(page).getByRole('radio', { name: '2 years' }).check();
    // Only what is near the viewport is drawn; fitted to the year level, that is everything.
    await levelControl(page).getByRole('radio', { name: 'Year', exact: true }).check();
    await expect(current(page)).toHaveText('2026');
    await expect(count('month')).toHaveCount(24);
    await expect(count('quarter')).toHaveCount(8);
    await expect(count('half')).toHaveCount(4);
    await expect(count('year')).toHaveCount(2);
    await expect(page.locator('.strata-reading h2')).not.toHaveClass(/strata-pending-title/);
  });

  test('rolling groups stay balanced when the calendar would cut them', async ({ page }) => {
    await open(page, '/?today=2026-08-14&speed=0&store=0');
    const quarters = page.locator('.strata-rail-row[data-level="quarter"] .strata-block');
    await expect(quarters).toHaveCount(5); // Q3 2025 and Q3 2026 are both cut by the range
    await levelControl(page).getByRole('radio', { name: 'Quarter' }).check();
    await expect(page.locator('.strata-chip[data-quiet]')).toContainText('2 of 3 months');

    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('radio', { name: 'From range start' }).check();
    await expect(quarters).toHaveCount(4);
    await expect(page.locator('.strata-chip[data-quiet]')).toHaveCount(0);
  });

  test('a custom range shows one summary for exactly those dates', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Custom' }).click();
    await page.getByRole('textbox', { name: 'From' }).fill('2026-09-14');
    await page.getByRole('textbox', { name: 'To' }).fill('2026-11-02');
    await page.getByRole('button', { name: 'Show this range' }).click();

    await expect(current(page)).toHaveText('14 Sep – 2 Nov 2026');
    await expect(page.locator('.strata-rail-row')).toHaveCount(0);
    await expect(page.locator('.strata-brush-window')).toBeVisible();
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeDisabled();
    await expect(page.locator('.strata-reading > p').first()).toContainText('between 14 Sep and 2 Nov 2026');

    // The window on the rail is the same range, and moving its end changes it.
    const end = page.getByRole('slider', { name: 'Range end' });
    await end.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(current(page)).toHaveText('14 Sep – 9 Nov 2026');

    await rangeControl(page).getByRole('radio', { name: '1 year' }).check();
    await expect(page.locator('.strata-rail-row')).toHaveCount(4);
  });
});

test.describe('states', () => {
  test('a period with nothing recorded has its own state in the summary and in the rail', async ({ page }) => {
    await open(page);
    const may = block(page, 'month:2026-05');
    await expect(may).toHaveAttribute('data-status', 'empty');
    await may.click();
    await expect(page.locator('.strata-empty h2')).toHaveText('Nothing recorded in May 2026');
    await expect(page.locator('.strata-measures')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.locator('.strata-empty-actions').getByRole('button', { name: 'June 2026' }).click();
    await expect(current(page)).toHaveText('June 2026');
    await expect(page.locator('.strata-reading > p').first()).toContainText('last month with data');
  });

  test('summaries arrive in parts while the rest are still loading', async ({ page }) => {
    await page.goto('/?today=2026-12-06&speed=4&store=0');
    await expect(page.locator('.strata-pending-title')).toHaveText('Summarising December 2026');
    await expect(page.locator('.strata-summary')).toHaveAttribute('aria-busy', 'true');
    // Months come first; the year is still on its way when December is ready.
    await expect(page.locator('.strata-reading h2')).not.toHaveClass(/strata-pending-title/, { timeout: 15_000 });
    await expect(block(page, 'year:2026')).toHaveAttribute('data-status', 'loading');
  });

  test('a failed request says so and can be tried again', async ({ page }) => {
    await page.goto('/?today=2026-12-06&speed=0.2&store=0&fail=1');
    await expect(page.getByRole('alert')).toContainText('could not be loaded');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator('.strata-reading h2')).toHaveText(/dosing interval/i);
  });
});

test.describe('options', () => {
  test('switch the source, hide the measures and change the opening level', async ({ page }) => {
    await open(page);
    await expect(page.locator('.strata-measure')).not.toHaveCount(0);
    await expect(page.locator('.strata-measure[data-panel="provenance"]')).toContainText('field notes');

    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('radio', { name: /Institution insights/ }).check();
    await expect(page.locator('.strata-reading > p').first()).toContainText('clinicians');
    await expect(page).toHaveURL(/dataset=institution/);

    await page.getByRole('switch', { name: /Measures/ }).uncheck();
    await expect(page.locator('.strata-measure')).toHaveCount(0);

    await page.getByRole('radiogroup', { name: 'Open at' }).getByRole('radio', { name: 'Quarter' }).check();
    await expect(current(page)).toHaveText('Q4 2026');
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).check();
    await expect(page.locator('.strata')).toHaveAttribute('data-theme', 'dark');
  });

  test('a host palette set through tokens replaces the default colours', async ({ page }) => {
    await open(page);
    const accent = () =>
      page.locator('.strata-block[aria-current="true"]').evaluate((element) => getComputedStyle(element).backgroundColor);
    const orange = await accent();
    await open(page, `${DEMO}&palette=cobalt`);
    expect(await accent()).not.toBe(orange);
  });
});
