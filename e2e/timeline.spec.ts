import { type Locator, type Page, expect, test } from '@playwright/test';

// A pinned date and no simulated delay keep every run the same.
const DEMO = '/?today=2026-12-06&speed=0&store=0';

/** The full name of the selected period, at the head of its detail. */
const selected = (page: Page) => page.locator('.strata-detail-title h2');
const row = (page: Page) => page.locator('.strata-row-viewport');
const cards = (page: Page) => page.locator('.strata-layer[data-phase="current"] .strata-card');
const card = (page: Page, id: string) => page.locator(`.strata-layer[data-phase="current"] .strata-card[data-period^="${id}"]`);
const dots = (page: Page) => page.locator('.strata-dot');
const dot = (page: Page, id: string) => page.locator(`.strata-dot[data-period^="${id}"]`);
const rangeControl = (page: Page) => page.getByRole('radiogroup', { name: 'Range' });
const levelControl = (page: Page) => page.getByRole('radiogroup', { name: 'Level' });
const zoomSlider = (page: Page) => page.getByRole('slider', { name: 'Zoom level' });

async function open(page: Page, url = DEMO) {
  await page.goto(url);
  await expect(page.locator('.strata-reading h3')).not.toHaveClass(/strata-pending-title/);
}

/** The periods whose cards are wholly on screen, as short ids such as `month:2026-09`. */
async function shown(page: Page): Promise<string[]> {
  return cards(page).evaluateAll((elements) => {
    const viewport = document.querySelector('.strata-row-viewport')!.getBoundingClientRect();
    return elements
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return box.left >= viewport.left - 1 && box.right <= viewport.right + 1;
      })
      .map((element) => {
        const [level, start] = (element as HTMLElement).dataset.period!.split(':');
        return `${level}:${start!.slice(0, 7)}`;
      });
  });
}

/** Waits for the row to stop moving: whole cards that stay where they are, and no level on its way out. */
async function atRest(page: Page) {
  const layer = page.locator('.strata-layer[data-phase="current"]');
  const still = async () => {
    let before = '';
    await expect
      .poll(
        async () => {
          const now = await layer.evaluate((element) => {
            const style = getComputedStyle(element);
            const first = Number(style.getPropertyValue('--first'));
            const whole = Math.abs(first - Math.round(first)) < 0.0001;
            return `${(element as HTMLElement).dataset.level} ${first} ${style.getPropertyValue('--slot')} ${whole}`;
          });
          const settled = now === before && now.endsWith('true');
          before = now;
          return settled;
        },
        { intervals: [90] },
      )
      .toBe(true);
  };
  await still();
  await expect(page.locator('.strata-layer[data-phase="leaving"]')).toHaveCount(0);
  await still();
}

/**
 * The demo with its mock source held (`?hold=1`): nothing is delivered or written until the test lets it through.
 * A test stands on each state the page would otherwise only pass through.
 */
const held = (page: Page) => ({
  release: (count = 1) => page.evaluate((n) => (window as unknown as { strataGate: { release(n: number): void } }).strataGate.release(n), count),
  waiting: () => page.evaluate(() => (window as unknown as { strataGate: { waiting: number } }).strataGate.waiting),
});

/** Turns the wheel over the cards until `done` holds. Positive `deltaY` zooms out. */
async function wheelUntil(page: Page, deltaY: number, done: () => Promise<boolean>) {
  const box = (await row(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.8, box.y + 24);
  for (let turn = 0; turn < 80 && !(await done()); turn += 1) {
    await page.mouse.wheel(0, deltaY);
    await page.waitForTimeout(16);
  }
  expect(await done()).toBe(true);
  await atRest(page);
}

const levelIs = (page: Page, level: string) => async () => (await row(page).getAttribute('data-level')) === level;
const left = async (locator: Locator) => (await locator.boundingBox())!.x;
const colour = (locator: Locator, property: string) =>
  locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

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
        chrome: document.querySelectorAll('header:not(.strata header), footer, form[action], [role="banner"], h1').length,
      };
    });
    expect(facts).toEqual({ children: 1, pageScrolls: false, fills: true, chrome: 0 });
  });

  test('is light by default, whatever the system prefers', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await open(page);
    const lightness = () =>
      page.locator('.strata').evaluate((element) => {
        const context = document.createElement('canvas').getContext('2d')!;
        context.fillStyle = getComputedStyle(element).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
        return (red! + green! + blue!) / 3;
      });
    expect(await lightness()).toBeGreaterThan(235);
    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'System' }).check();
    expect(await lightness()).toBeLessThan(60);
  });

  test('opens on one year of months, at the month in progress', async ({ page }) => {
    await open(page);
    await expect(rangeControl(page).getByRole('radio', { name: '1 year' })).toBeChecked();
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeChecked();
    await expect(levelControl(page).locator('[data-current]')).toContainText('Month');
    await expect(selected(page)).toHaveText('December 2026');
    await expect(row(page)).toHaveAttribute('data-level', 'month');
    expect(await shown(page)).toEqual(['month:2026-09', 'month:2026-10', 'month:2026-11', 'month:2026-12']);

    const december = card(page, 'month:2026-12');
    await expect(december).toHaveAttribute('data-selected', 'true');
    await expect(december.locator('.strata-badge')).toHaveText('In progress');
    await expect(december.getByRole('button', { name: /^Dec 2026/ })).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.strata-when')).toContainText('In progress, through 6 Dec 2026');

    await expect(dots(page)).toHaveCount(12);
    await expect(dot(page, 'month:2026-12')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('.strata-dot[data-in-window]')).toHaveCount(4);
  });

  test('keeps the whole summary of the selected period in view', async ({ page }) => {
    await open(page);
    const words = (await page.locator('.strata-reading-text p').allInnerTexts()).join(' ').split(/\s+/).filter(Boolean);
    expect(words.length).toBeGreaterThanOrEqual(150);
    expect(words.length).toBeLessThanOrEqual(200);
    // At this size all of it fits: nothing to scroll, and nothing off the page.
    const reading = await page.locator('.strata-reading-text').evaluate((element) => {
      const text = element.getBoundingClientRect();
      const body = element.closest('.strata-detail-body')!.getBoundingClientRect();
      return { inside: text.top >= body.top && text.bottom <= body.bottom, onPage: body.bottom <= window.innerHeight };
    });
    expect(reading).toEqual({ inside: true, onPage: true });

    // On a short screen the detail scrolls on its own; the page still does not.
    await page.setViewportSize({ width: 1024, height: 600 });
    const body = await page.locator('.strata-detail-body').evaluate((element) => ({
      scrolls: element.scrollHeight > element.clientHeight,
      overflow: getComputedStyle(element).overflowY,
      mask: getComputedStyle(element).maskImage,
      nestedScrollers: [...element.querySelectorAll('*')].filter(
        (child) => ['auto', 'scroll'].includes(getComputedStyle(child).overflowY) && child.scrollHeight > child.clientHeight,
      ).length,
      focusable: element.tabIndex,
      pageScrolls: document.documentElement.scrollHeight > window.innerHeight,
    }));
    expect(body).toEqual({ scrolls: true, overflow: 'auto', mask: 'none', nestedScrollers: 0, focusable: 0, pageScrolls: false });
  });

  test('folds the full summary away to give the cards the height', async ({ page }) => {
    await open(page);
    const december = card(page, 'month:2026-12');
    const linesShown = () =>
      december
        .locator('.strata-card-text > div')
        .evaluate((text) => {
          const visibleHeight = Math.min(text.clientHeight, text.parentElement!.clientHeight);
          return Math.round(visibleHeight / parseFloat(getComputedStyle(text).lineHeight));
        });
    const themesShown = () =>
      december.locator('.strata-chips').evaluate((list) => {
        const box = list.getBoundingClientRect();
        return [...list.children].filter((chip) => chip.getBoundingClientRect().bottom <= box.bottom + 1).length;
      });

    // Short, the card still carries every part: counts, one row of themes, and a little of the summary.
    const short = (await december.boundingBox())!.height;
    const shortLines = await linesShown();
    expect(shortLines).toBeGreaterThan(0);
    await expect(december.locator('.strata-counts dd').first()).toBeVisible();
    await expect(december.locator('.strata-dist-key li').first()).toBeVisible();
    expect(await themesShown()).toBe(2);

    await page.getByRole('button', { name: 'Hide the full summary' }).click();
    await expect(page.locator('.strata-detail-body')).toHaveCount(0);
    await expect(page.locator('.strata-detail-teaser')).toContainText(/dosing interval/i);
    expect((await december.boundingBox())!.height).toBeGreaterThan(short * 1.6);
    expect(await linesShown()).toBeGreaterThan(shortLines + 4);
    expect(await themesShown()).toBe(3);
    await expect(december.getByRole('heading', { name: 'Key themes' })).toBeVisible();
    await expect(december.locator('.strata-counts dd')).toHaveCount(3);

    await page.getByRole('button', { name: 'Show the full summary' }).click();
    await expect(page.locator('.strata-detail-body')).toBeVisible();
  });
});

test.describe('cards', () => {
  test('scrolls only the selected card summary and resets when selection changes', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await open(page);
    const december = card(page, 'month:2026-12');
    const november = card(page, 'month:2026-11');
    const text = december.getByRole('group', { name: 'Summary for Dec 2026' });
    const scrollTop = () => text.evaluate((element) => element.scrollTop);
    const initialZoom = await zoomSlider(page).inputValue();

    await expect.poll(() => text.evaluate((element) => ({
      gutter: (element as HTMLElement).offsetWidth - element.clientWidth,
      scrollbar: getComputedStyle(element).scrollbarWidth,
    }))).toEqual({ gutter: 0, scrollbar: 'none' });
    await expect(text).not.toHaveAttribute('data-more-above');
    await expect(text).toHaveAttribute('data-more-below');

    await december.getByRole('button', { name: /^Dec 2026/ }).focus();
    await page.keyboard.press('Tab');
    await expect(text).toBeFocused();
    await text.hover();
    await page.mouse.wheel(0, -300);
    await expect(zoomSlider(page)).toHaveValue(initialZoom);

    // Chromium can still be scrolling after mouse.wheel resolves.
    const wheelScroll = await text.evaluateHandle((element) => ({
      finished: new Promise<void>((resolve) => {
        element.addEventListener('scrollend', () => resolve(), { once: true });
      }),
    }));
    await page.mouse.wheel(0, 80);
    await expect.poll(scrollTop).toBeGreaterThan(0);
    await wheelScroll.evaluate(({ finished }) => finished);
    await wheelScroll.dispose();
    await expect(text).toHaveAttribute('data-more-above');
    await expect(text).toHaveAttribute('data-more-below');

    await page.keyboard.press('End');
    await expect.poll(() => text.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const last = element.querySelector('p:last-child')!.getBoundingClientRect();
      return last.bottom <= bounds.bottom + 1 && window.scrollY === 0;
    })).toBe(true);
    await expect(text).toHaveAttribute('data-more-above');
    await expect(text).not.toHaveAttribute('data-more-below');
    await page.mouse.wheel(0, 300);
    await expect(zoomSlider(page)).toHaveValue(initialZoom);
    await expect(row(page)).toHaveAttribute('data-level', 'month');

    await november.locator('.strata-card-text').click();
    await expect(november.locator('.strata-card-text')).toHaveAttribute('data-card-scroll', 'true');
    await expect(text).toHaveCount(0);
    await december.getByRole('button', { name: /^Dec 2026/ }).click();
    await expect.poll(scrollTop).toBe(0);

    await wheelUntil(page, 90, levelIs(page, 'quarter'));
  });

  test('say each sentiment in a word and a figure, in one colour throughout', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Hide the full summary' }).click();
    const seen = new Map<string, string>();
    const check = async (id: string, word: string) => {
      const item = card(page, id);
      await expect(item).toHaveAttribute('data-tone', word.toLowerCase());
      await expect(item.locator('.strata-tone')).toHaveText(new RegExp(`^${word}, score [+−]\\d\\.\\d\\d$`));
      const tone = await colour(item.locator('.strata-tone-dot'), 'background-color');
      // The bar, its key and the curve all use the colour of the pill.
      const band = item.locator('.strata-dist-key li', { hasText: word }).locator('.strata-swatch');
      expect(await colour(band, 'background-color')).toBe(tone);
      expect(await colour(item.locator('.strata-spark-line'), 'stroke')).toBe(tone);
      await expect(item.locator('.strata-dist-key li')).toHaveCount(3);
      await expect(item.locator('.strata-dist-key li').first()).toHaveText(/^Positive \d+%$/);
      seen.set(word, tone);
    };
    await check('month:2026-09', 'Mixed');
    await check('month:2026-10', 'Positive');
    await page.getByRole('button', { name: 'Earlier months' }).click();
    await atRest(page);
    await check('month:2026-08', 'Negative');
    await check('month:2026-06', 'Positive');
    expect(new Set(seen.values()).size).toBe(3);

    // The detail adds changes and further themes to the figures on the card.
    await card(page, 'month:2026-08').click();
    await page.getByRole('button', { name: 'Show the full summary' }).click();
    const detail = page.locator('.strata-detail');
    await expect(detail.locator('.strata-tone, .strata-ring, [data-panel="stats"]')).toHaveCount(0);
    await expect(detail.locator('[data-panel="changes"] dd')).toHaveText(['+up 12%', '+up 6%']);
    await expect(detail.locator('[data-panel="additional-themes"] .strata-bar-label')).toHaveText('Patient selection');
    await expect(detail.locator('[data-panel="provenance"]')).toContainText('field notes');
  });

  test('page with the arrows at the edges of the row', async ({ page }) => {
    await open(page);
    const earlier = page.getByRole('button', { name: 'Earlier months' });
    const later = page.getByRole('button', { name: 'Later months' });
    const middlePage = ['month:2026-05', 'month:2026-06', 'month:2026-07', 'month:2026-08'];
    await expect(page.getByRole('region', { name: 'Summaries by month' })).toHaveAttribute('aria-roledescription', 'carousel');
    await expect(later).toBeDisabled();

    await earlier.click();
    await expect(later).toBeEnabled();
    await atRest(page);
    expect(await shown(page)).toEqual(middlePage);
    // Paging moves the view, not the selection.
    await expect(selected(page)).toHaveText('December 2026');

    await earlier.click();
    await expect(earlier).toBeDisabled();
    await atRest(page);
    expect(await shown(page)).toEqual(['month:2026-01', 'month:2026-02', 'month:2026-03', 'month:2026-04']);

    await later.click();
    await expect(earlier).toBeEnabled();
    await atRest(page);
    expect(await shown(page)).toEqual(middlePage);
  });

  test('pan when dragged, and the drag does not select what it started on', async ({ page }) => {
    await open(page);
    const marker = card(page, 'month:2026-10');
    const before = await left(marker);
    const box = (await marker.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y, { steps: 6 });
    await page.mouse.move(x + 260, y, { steps: 6 });
    await expect(row(page)).toHaveAttribute('data-dragging', 'true');
    expect((await left(marker)) - before).toBeCloseTo(260, 0);
    await page.waitForTimeout(200); // rest before letting go, so nothing is flung
    await page.mouse.up();
    await atRest(page);

    // It settles on whole cards, one month earlier, with the selection where it was.
    expect(await shown(page)).toEqual(['month:2026-08', 'month:2026-09', 'month:2026-10', 'month:2026-11']);
    await expect(selected(page)).toHaveText('December 2026');
    await expect(page.locator('.strata-dot[data-in-window]')).toHaveCount(4);
    await expect(dot(page, 'month:2026-08')).toHaveAttribute('data-in-window', 'true');

    await marker.click();
    await expect(selected(page)).toHaveText('October 2026');
    await expect(marker).toHaveAttribute('data-selected', 'true');
  });

  test('move with the keyboard: across periods, up and down levels, in and out', async ({ page }) => {
    await open(page);
    await card(page, 'month:2026-12').getByRole('button', { name: /^Dec 2026/ }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(selected(page)).toHaveText('November 2026');
    await page.keyboard.press('Home');
    await expect(selected(page)).toHaveText('January 2026');
    expect(await shown(page)).toContain('month:2026-01');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(selected(page)).toHaveText('Q4 2026');
    await expect(row(page)).toHaveAttribute('data-level', 'quarter');
    await page.keyboard.press('ArrowUp');
    await expect(selected(page)).toHaveText('H2 2026');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    // Back down to the month it left from.
    await expect(selected(page)).toHaveText('November 2026');
    await expect(page.locator('.strata-card-title[aria-current="true"]')).toBeFocused();

    // Coming down a level lands on as many cards as fit; plus and minus zoom from there.
    await expect(zoomSlider(page)).toHaveAttribute('aria-valuetext', '5 months');
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect(zoomSlider(page)).toHaveAttribute('aria-valuetext', '3 months');
    await page.keyboard.press('-');
    await expect(zoomSlider(page)).toHaveAttribute('aria-valuetext', '4 months');
    expect(await shown(page)).toContain('month:2026-11');
    await expect(page.locator('.strata-card-title[aria-current="true"]')).toBeFocused();
  });
});

test.describe('zoom', () => {
  test('changes level as it zooms out and comes back to the same month zooming in', async ({ page }) => {
    await open(page);
    const seen: string[] = [];
    for (const level of ['quarter', 'half', 'year']) {
      await wheelUntil(page, 90, levelIs(page, level));
      seen.push((await selected(page).innerText()).trim());
      await expect(card(page, level).first()).toBeVisible();
    }
    expect(seen).toEqual(['Q4 2026', 'H2 2026', '2026']);
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeChecked();
    await expect(levelControl(page).locator('[data-current]')).toContainText('Year');
    await expect(dots(page)).toHaveCount(1);

    await wheelUntil(page, -90, levelIs(page, 'month'));
    await expect(selected(page)).toHaveText('December 2026');
    expect(await shown(page)).toContain('month:2026-12');
  });

  test('fits more cards before it changes level, and keeps the place in time', async ({ page }) => {
    await open(page);
    await dot(page, 'month:2026-03').click();
    await expect(selected(page)).toHaveText('March 2026');
    await atRest(page);

    const out = page.getByRole('button', { name: 'Zoom out' });
    const text = async () => (await zoomSlider(page).getAttribute('aria-valuetext'))!;
    const steps = [await text()];
    while (await out.isEnabled()) {
      await out.click();
      await atRest(page);
      steps.push(await text());
      // Whatever the level, the period holding March is on screen and selected.
      await expect(page.locator('.strata-card[data-selected]')).toBeInViewport({ ratio: 1 });
    }
    expect(steps).toEqual(['4 months', '5 months', '2 quarters', '3 quarters', '4 quarters', '2 half-years', '1 year']);
    await expect(selected(page)).toHaveText('2026');

    const zoomIn = page.getByRole('button', { name: 'Zoom in' });
    for (let step = 0; step < 6; step += 1) await zoomIn.click();
    await atRest(page);
    await expect(selected(page)).toHaveText('March 2026');
    expect(await shown(page)).toContain('month:2026-03');
    expect(await text()).toBe('4 months');

    // The slider is the same control: all the way left is the least detail.
    await zoomSlider(page).focus();
    await page.keyboard.press('Home');
    await atRest(page);
    await expect(selected(page)).toHaveText('2026');
    await page.keyboard.press('End');
    await atRest(page);
    expect(await text()).toBe('2 months');
    await expect(selected(page)).toHaveText('March 2026');
  });

  test('merges cards into their parent and splits them back', async ({ page }) => {
    await open(page);
    const zoomOut = page.getByRole('button', { name: 'Zoom out' });
    await zoomOut.click();
    await expect(zoomSlider(page)).toHaveAttribute('aria-valuetext', '5 months');
    await atRest(page);
    const months = ['month:2026-08', 'month:2026-09', 'month:2026-10', 'month:2026-11', 'month:2026-12'];
    expect(await shown(page)).toEqual(months);
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-selected', 'true');

    await zoomOut.click();
    await expect(row(page)).toHaveAttribute('data-level', 'quarter');
    await atRest(page);
    expect(await shown(page)).toEqual(['quarter:2026-07', 'quarter:2026-10']);
    await expect(card(page, 'quarter:2026-10')).toHaveAttribute('data-selected', 'true');
    await expect(page.locator('[data-panel="built-from"] .strata-child-name')).toHaveText([
      'October 2026',
      'November 2026',
      'December 2026',
    ]);

    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(row(page)).toHaveAttribute('data-level', 'month');
    await atRest(page);
    expect(await shown(page)).toEqual(months);
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-selected', 'true');
  });

  test('zooms with a trackpad pinch', async ({ page }) => {
    await open(page);
    await card(page, 'month:2026-12').locator('[data-card-scroll]').hover();
    // A trackpad pinch arrives as a wheel event with the control key down.
    await page.keyboard.down('Control');
    for (let turn = 0; turn < 40 && !(await levelIs(page, 'quarter')()); turn += 1) await page.mouse.wheel(0, 12);
    await page.keyboard.up('Control');
    await atRest(page);
    await expect(selected(page)).toHaveText('Q4 2026');
  });

  test('holds a pinned level while zooming, and Auto keeps the level it was on', async ({ page }) => {
    await open(page);
    await levelControl(page).getByRole('radio', { name: 'Quarter' }).check();
    await expect(selected(page)).toHaveText('Q4 2026');
    await atRest(page);
    // Two quarters show about as much time as the four months did.
    expect(await shown(page)).toEqual(['quarter:2026-07', 'quarter:2026-10']);

    const box = (await row(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 24);
    for (let turn = 0; turn < 20; turn += 1) await page.mouse.wheel(0, 120);
    await atRest(page);
    // Zooming all the way out only fits every quarter. The level never moved.
    await expect(row(page)).toHaveAttribute('data-level', 'quarter');
    expect(await shown(page)).toHaveLength(4);
    await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    for (let turn = 0; turn < 20; turn += 1) await page.mouse.wheel(0, -120);
    await atRest(page);
    await expect(row(page)).toHaveAttribute('data-level', 'quarter');
    expect(await shown(page)).toHaveLength(2);
    await expect(selected(page)).toHaveText('Q4 2026');

    await levelControl(page).getByRole('radio', { name: 'Auto' }).check();
    await expect(selected(page)).toHaveText('Q4 2026');
    await wheelUntil(page, 90, levelIs(page, 'half'));
  });

  test('changes level without motion for a reader who prefers less of it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await levelControl(page).getByRole('radio', { name: 'Year', exact: true }).check();
    await expect(page.locator('.strata-layer')).toHaveCount(1);
    await expect(selected(page)).toHaveText('2026');
    const moving = await page.locator('.strata-slot').evaluateAll((slots) => slots.filter((slot) => slot.getAnimations().length > 0).length);
    expect(moving).toBe(0);
  });
});

test.describe('the timeline', () => {
  test('marks every period, and a click on one selects it and brings its card in', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('navigation', { name: 'Timeline' })).toBeVisible();
    await expect(dot(page, 'month:2026-02')).toHaveAccessibleName('Month: February 2026');
    await expect(dot(page, 'month:2026-12')).toHaveAccessibleName('Month: December 2026, in progress');

    await dot(page, 'month:2026-02').click();
    await atRest(page);
    await expect(selected(page)).toHaveText('February 2026');
    await expect(dot(page, 'month:2026-02')).toHaveAttribute('aria-current', 'true');
    expect(await shown(page)).toEqual(['month:2026-02', 'month:2026-03', 'month:2026-04', 'month:2026-05']);

    // From a dot, the arrow keys walk the line.
    await page.keyboard.press('ArrowRight');
    await expect(selected(page)).toHaveText('March 2026');
    await expect(dot(page, 'month:2026-03')).toBeFocused();
  });

  test('pans the cards when its window is dragged', async ({ page }) => {
    await open(page);
    const windowBox = (await page.locator('.strata-window').boundingBox())!;
    const step = windowBox.width / 4;
    const y = windowBox.y + windowBox.height - 6;
    const x = windowBox.x + windowBox.width / 2 + 10;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - step * 2, y, { steps: 8 });
    // The cards follow the window while it moves.
    expect(await shown(page)).toEqual(['month:2026-07', 'month:2026-08', 'month:2026-09', 'month:2026-10']);
    await page.mouse.move(x - step * 4.2, y, { steps: 8 });
    await page.mouse.up();
    await atRest(page);

    expect(await shown(page)).toEqual(['month:2026-05', 'month:2026-06', 'month:2026-07', 'month:2026-08']);
    expect((await page.locator('.strata-window').boundingBox())!.x).toBeCloseTo(windowBox.x - step * 4, 0);
    await expect(selected(page)).toHaveText('December 2026');
    await expect(row(page)).toHaveAttribute('data-level', 'month');
  });

  test('shows more or fewer cards when its window is resized', async ({ page }) => {
    await open(page);
    const windowBox = (await page.locator('.strata-window').boundingBox())!;
    const step = windowBox.width / 4;
    const y = windowBox.y + windowBox.height / 2;
    await page.mouse.move(windowBox.x, y);
    await page.mouse.down();
    await page.mouse.move(windowBox.x - step * 0.9, y, { steps: 8 });
    await page.mouse.up();
    await atRest(page);
    expect(await shown(page)).toEqual(['month:2026-08', 'month:2026-09', 'month:2026-10', 'month:2026-11', 'month:2026-12']);
    await expect(zoomSlider(page)).toHaveAttribute('aria-valuetext', '5 months');

    // The handles are sliders, so the keyboard resizes too; the body moves the window.
    const end = page.getByRole('slider', { name: 'Window end' });
    await end.focus();
    await expect(end).toHaveAttribute('aria-valuetext', '5 months, Aug 2026 to Dec 2026');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await shown(page)).toEqual(['month:2026-08', 'month:2026-09', 'month:2026-10']);
    await page.getByRole('button', { name: /^Visible months/ }).focus();
    await page.keyboard.press('ArrowLeft');
    expect(await shown(page)).toEqual(['month:2026-07', 'month:2026-08', 'month:2026-09']);
    await page.keyboard.press('Home');
    expect(await shown(page)).toEqual(['month:2026-01', 'month:2026-02', 'month:2026-03']);
    // It never grows past what stays readable, nor shrinks to nothing.
    await end.focus();
    for (let press = 0; press < 8; press += 1) await page.keyboard.press('ArrowRight');
    expect(await shown(page)).toHaveLength(5);
    for (let press = 0; press < 8; press += 1) await page.keyboard.press('ArrowLeft');
    expect(await shown(page)).toHaveLength(2);
  });
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });

  test('swipes through the selected card summary without moving the row', async ({ page }) => {
    await open(page);
    const december = card(page, 'month:2026-12');
    const text = december.getByRole('group', { name: 'Summary for Dec 2026' });
    const box = (await text.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 6; step += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: y - step * 12 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => text.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(row(page)).toHaveAttribute('data-level', 'month');
    await expect(selected(page)).toHaveText('December 2026');
  });

  test('pinching with two fingers changes level, a swipe pans, and a tap selects', async ({ page }) => {
    await open(page);
    const box = (await row(page).boundingBox())!;
    const y = box.y + box.height / 2;
    const client = await page.context().newCDPSession(page);
    const touch = (type: string, points: number[]) =>
      client.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: points.map((x, id) => ({ x, y, id })),
      });

    await touch('touchStart', [700]);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', [700 + step * 33]);
    await page.waitForTimeout(200);
    await touch('touchEnd', []);
    await atRest(page);
    expect(await shown(page)).toEqual(['month:2026-09', 'month:2026-10', 'month:2026-11']);

    await touch('touchStart', [200, 900]);
    for (let step = 1; step <= 22 && !(await levelIs(page, 'year')()); step += 1) {
      await touch('touchMove', [200 + step * 15, 900 - step * 15]);
    }
    await touch('touchEnd', []);
    await atRest(page);
    await expect(row(page)).toHaveAttribute('data-level', 'year');
    await expect(selected(page)).toHaveText('2026');

    await levelControl(page).getByRole('radio', { name: 'Half-year' }).check();
    await atRest(page);
    await card(page, 'half:2026-01').tap();
    await expect(selected(page)).toHaveText('H1 2026');
  });

  test('gives every control a target of at least 44 pixels', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Earlier months' }).tap();
    await atRest(page);
    const small = await page
      .locator(
        '.strata-toolbar :is(.strata-segment input, button, input[type="range"]), .strata-row-arrow, .strata-detail button, .strata-dot, .strata-window-handle',
      )
      .evaluateAll((controls) =>
        controls
          .map((control) => ({ box: control.getBoundingClientRect(), name: control.className || control.tagName }))
          .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
          .map(({ box, name }) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`),
      );
    expect(small).toEqual([]);
  });
});

test.describe('ranges', () => {
  test('each preset rebuilds the hierarchy and its summaries', async ({ page }) => {
    await open(page);
    await rangeControl(page).getByRole('radio', { name: '3 months' }).check();
    await expect(dots(page)).toHaveCount(3);
    expect(await shown(page)).toEqual(['month:2026-10', 'month:2026-11', 'month:2026-12']);
    await expect(levelControl(page).getByRole('radio', { name: 'Year', exact: true })).toBeDisabled();
    await expect(levelControl(page).getByRole('radio', { name: 'Quarter' })).toBeEnabled();

    await rangeControl(page).getByRole('radio', { name: '6 months' }).check();
    await expect(dots(page)).toHaveCount(6);
    await expect(levelControl(page).getByRole('radio', { name: 'Half-year' })).toBeEnabled();

    await rangeControl(page).getByRole('radio', { name: '2 years' }).check();
    await expect(dots(page)).toHaveCount(24);
    await expect(selected(page)).toHaveText('December 2026');
    await levelControl(page).getByRole('radio', { name: 'Year', exact: true }).check();
    await atRest(page);
    await expect(selected(page)).toHaveText('2026');
    await expect(dots(page)).toHaveCount(2);
    expect(await shown(page)).toEqual(['year:2025-01', 'year:2026-01']);
    await expect(page.locator('.strata-reading h3')).not.toHaveClass(/strata-pending-title/);
    await levelControl(page).getByRole('radio', { name: 'Quarter' }).check();
    await expect(dots(page)).toHaveCount(8);
  });

  test('rolling groups stay balanced when the calendar would cut them', async ({ page }) => {
    await open(page, '/?today=2026-08-14&speed=0&store=0');
    await levelControl(page).getByRole('radio', { name: 'Quarter' }).check();
    await expect(dots(page)).toHaveCount(5); // Q3 2025 and Q3 2026 are both cut by the range
    await expect(page.locator('.strata-when .strata-badge[data-quiet]')).toContainText('2 of 3 months');
    await expect(page.locator('.strata-card[data-selected] .strata-badge')).toHaveText('In progress');

    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('radio', { name: 'From range start' }).check();
    await expect(dots(page)).toHaveCount(4);
    await expect(page.locator('.strata-badge[data-quiet]')).toHaveCount(0);
  });

  test('a custom range shows one summary for exactly those dates, once it is asked for', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Custom' }).click();
    await page.getByRole('textbox', { name: 'From' }).fill('2026-09-14');
    await page.getByRole('textbox', { name: 'To' }).fill('2026-11-02');
    await page.getByRole('button', { name: 'Show this range' }).click();

    // Choosing the dates writes nothing: the summary waits to be asked for.
    await expect(cards(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Generate summary for 14 Sep – 2 Nov 2026' }).click();

    await expect(selected(page)).toHaveText('14 Sep – 2 Nov 2026');
    await expect(cards(page)).toHaveCount(1);
    await expect(dots(page)).toHaveCount(0);
    await expect(page.locator('.strata-brush-window')).toBeVisible();
    await expect(levelControl(page).getByRole('radio', { name: 'Auto' })).toBeDisabled();
    await expect(zoomSlider(page)).toBeDisabled();
    await expect(page.locator('.strata-reading-text p').first()).toContainText('between 14 Sep and 2 Nov 2026');
    // With the row to itself the card holds the words and every measure.
    await expect(cards(page).locator('.strata-counts dd')).toHaveCount(3);

    // The window on the line is the same range, and moving its end changes it.
    const end = page.getByRole('slider', { name: 'Range end' });
    await end.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(page.getByRole('button', { name: 'Generate summary for 14 Sep – 9 Nov 2026' })).toBeVisible();

    await rangeControl(page).getByRole('radio', { name: '1 year' }).check();
    await expect(dots(page)).toHaveCount(12);
  });
});

test.describe('states', () => {
  test('a period with nothing recorded has its own state on its card, its dot and in the detail', async ({ page }) => {
    await open(page);
    const may = dot(page, 'month:2026-05');
    await expect(may).toHaveAttribute('data-status', 'empty');
    await expect(may).toHaveAccessibleName('Month: May 2026, nothing recorded');
    await may.click();
    await atRest(page);
    await expect(card(page, 'month:2026-05')).toHaveAttribute('data-status', 'empty');
    await expect(card(page, 'month:2026-05')).toContainText('Nothing recorded');
    await expect(card(page, 'month:2026-05').locator('.strata-tone')).toHaveCount(0);
    await expect(page.locator('.strata-empty h3')).toHaveText('Nothing recorded in May 2026');
    await expect(page.locator('.strata-measures')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.locator('.strata-empty-actions').getByRole('button', { name: 'June 2026' }).click();
    await expect(selected(page)).toHaveText('June 2026');
    await expect(page.locator('.strata-reading-text p').first()).toContainText('last month with data');
  });

  test('summaries arrive card by card while the rest are still loading', async ({ page }) => {
    await page.goto('/?today=2026-12-06&speed=0&store=0&hold=load');
    // Nothing has been delivered yet.
    await expect(page.locator('.strata-pending-title')).toHaveText('Summarising December 2026');
    await expect(page.locator('.strata-detail')).toHaveAttribute('aria-busy', 'true');
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'loading');
    await expect(card(page, 'month:2026-12')).toContainText('Summarising');
    // Months come first; the year is still on its way when December is ready.
    await held(page).release();
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
    await page.locator('.strata-crumb', { hasText: /^2026$/ }).click();
    await expect(card(page, 'year:2026')).toHaveAttribute('data-status', 'loading');
  });

  test('a failed request says so and can be tried again', async ({ page }) => {
    await page.goto('/?today=2026-12-06&speed=0.2&store=0&fail=1');
    await expect(page.getByRole('alert')).toContainText('could not be loaded');
    await expect(card(page, 'month:2026-11')).toHaveAttribute('data-status', 'failed');
    await card(page, 'month:2026-11').getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator('.strata-reading h3')).toHaveText(/dosing interval/i);
    await expect(card(page, 'month:2026-11')).toHaveAttribute('data-status', 'ready');
  });
});

test.describe('options', () => {
  for (const [id, name, measure] of [
    ['wealth', 'Wealth management', 'Net flows'],
    ['research', 'Equity research', 'Upward revisions'],
    ['support', 'Customer support', 'Mean resolution time'],
    ['retail', 'Retail operations', 'Footfall'],
  ] as const) {
    test(`opens ${name} from Options and keeps it on reload`, async ({ page }) => {
      await open(page);
      const figures = page.locator('.strata-measure[data-panel="figures"]');
      await expect(figures).toContainText('Engagement');

      await page.getByRole('button', { name: 'Options' }).click();
      const source = page.getByRole('radio', { name: new RegExp(name) });
      await source.check();
      await expect(source).toBeChecked();
      await expect(figures.getByText(measure, { exact: true })).toBeVisible();
      expect(new URL(page.url()).searchParams.get('dataset')).toBe(id);

      await open(page, page.url());
      await expect(figures.getByText(measure, { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Options' }).click();
      await expect(source).toBeChecked();
    });
  }

  test('switch the source, hide the measures and change the opening level', async ({ page }) => {
    await open(page);
    await expect(page.locator('.strata-measure')).not.toHaveCount(0);
    await expect(page.locator('.strata-measure[data-panel="provenance"]')).toContainText('field notes');
    await expect(cards(page).first().locator('.strata-dist-bar')).toBeVisible();

    await page.getByRole('button', { name: 'Options' }).click();
    await page.getByRole('radio', { name: /Institution insights/ }).check();
    await expect(page.locator('.strata-reading-text p').first()).toContainText('clinicians');
    await expect(page).toHaveURL(/dataset=institution/);

    await page.getByRole('switch', { name: /Measures/ }).uncheck();
    await expect(page.locator('.strata-measure')).toHaveCount(0);
    await expect(page.locator('.strata-card-measures, .strata-spark, .strata-tone')).toHaveCount(0);

    await page.getByRole('switch', { name: /Full summary/ }).uncheck();
    await expect(page.locator('.strata-detail-body')).toHaveCount(0);
    await page.getByRole('switch', { name: /Full summary/ }).check();

    await page.getByRole('radiogroup', { name: 'Open at' }).getByRole('radio', { name: 'Quarter' }).check();
    await expect(selected(page)).toHaveText('Q4 2026');
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).check();
    await expect(page.locator('.strata')).toHaveAttribute('data-theme', 'dark');
  });

  test('a host palette set through tokens replaces the accent and leaves sentiment alone', async ({ page }) => {
    await open(page);
    const accent = () => colour(page.locator('.strata-dot[aria-current="true"] .strata-dot-mark'), 'background-color');
    const positive = () => colour(card(page, 'month:2026-12').locator('.strata-tone-dot'), 'background-color');
    const orange = await accent();
    const green = await positive();
    expect(await colour(card(page, 'month:2026-12'), 'border-top-color')).toBe(orange);
    await open(page, `${DEMO}&palette=cobalt`);
    expect(await accent()).not.toBe(orange);
    expect(await positive()).toBe(green);
  });
});

test.describe('generation', () => {
  const at = (state: string, speed: number, extra = '') => `/?today=2026-12-06&store=0&state=${state}&speed=${speed}${extra}`;
  // The mock source writes only when the test lets it, so every state below holds still while it is asserted.
  const hold = (state: string, extra = '') => at(state, 0, `&hold=1${extra}`);
  const stage = (page: Page) => page.locator('.strata-stage');
  const panel = (page: Page) => page.locator('.strata-generation');
  const rounds = (page: Page) => page.getByRole('list', { name: 'Rounds' }).getByRole('listitem');
  const said = (page: Page) => page.locator('[data-role="generation-status"]');
  const notice = (page: Page) => page.getByRole('group', { name: 'Missing summaries' });
  const chooseCustom = async (page: Page, from: string, to: string) => {
    await page.locator('[data-role="custom-range"]').click();
    await page.getByRole('textbox', { name: 'From' }).fill(from);
    await page.getByRole('textbox', { name: 'To' }).fill(to);
    await page.getByRole('button', { name: 'Show this range' }).click();
  };

  test('a first run says what will be generated, then shows it being written to the end', async ({ page }) => {
    await page.goto(hold('first-run'));

    // The guided start: what will be written, in numbers, how long it takes, and one thing to press.
    await expect(stage(page).getByRole('heading')).toHaveText('No summaries for this range yet');
    await expect(stage(page)).toContainText('19 summaries');
    await expect(page.getByRole('list', { name: 'What will be generated' }).getByRole('listitem')).toHaveText([
      '12 months',
      '4 quarters',
      '2 half-years',
      '1 year',
    ]);
    await expect(stage(page)).toContainText(/Takes (a few seconds|about \d+ to \d+ seconds)\./);
    await expect(page.locator('.strata-main .strata-button[data-variant="primary"]')).toHaveCount(1);
    await expect(cards(page)).toHaveCount(0);
    await expect(dots(page)).toHaveCount(0);
    await expect(rangeControl(page).getByRole('radio', { name: '6 months' })).toBeEnabled();
    await expect(panel(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Generate summaries' }).click();

    // The rounds in the order they are written, with counts, and a way to stop.
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Generating summaries');
    await expect(panel(page)).toBeFocused();
    await expect(panel(page).getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Summaries written' })).toHaveAttribute('max', '19');
    await expect(rounds(page)).toHaveCount(4);
    await expect(rounds(page).nth(0)).toHaveAttribute('aria-current', 'step');
    await expect(rounds(page).nth(0)).toContainText('Months');
    await expect(said(page)).toHaveText('Generating 19 summaries. The months come first.');

    // Cards fill in as their summaries arrive, while the rest are still being written.
    await held(page).release();
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
    await expect(panel(page)).toBeVisible();
    await expect(page.locator('.strata-written li').first()).toBeVisible();
    await expect(said(page)).toHaveText('Generating 19 summaries. The months come first.');

    // The quarters are not started until every month is written.
    await held(page).release(11);
    await expect(rounds(page).nth(0)).toContainText('12 of 12');
    await expect(rounds(page).nth(1)).toHaveAttribute('aria-current', 'step');
    await expect(said(page)).toHaveText('The months are done. Generating 4 quarters.');

    // Then the rest, a round at a time, in the order they are written.
    await held(page).release(4);
    await expect(rounds(page).nth(2)).toHaveAttribute('aria-current', 'step');
    await expect(said(page)).toHaveText('The quarters are done. Generating 2 half-years.');
    await held(page).release(2);
    await expect(rounds(page).nth(3)).toHaveAttribute('aria-current', 'step');
    await expect(said(page)).toHaveText('The half-years are done. Generating 1 year.');
    await expect(panel(page)).toBeVisible();

    // Done: the normal view, at the most recent period.
    await held(page).release();
    await expect(panel(page)).toHaveCount(0);
    await expect(selected(page)).toHaveText('December 2026');
    await expect(said(page)).toHaveText('All 19 summaries are ready.');
    await expect(dots(page)).toHaveCount(12);
    await expect(notice(page)).toHaveCount(0);
    await expect(page.locator('.strata-reading h3')).toHaveText(/dosing interval/i);
    await page.locator('.strata-crumb', { hasText: /^2026$/ }).click();
    await expect(card(page, 'year:2026')).toHaveAttribute('data-status', 'ready');
  });

  test('cancelling keeps what arrived and offers the rest', async ({ page }) => {
    await page.goto(hold('first-run'));
    await page.getByRole('button', { name: 'Generate summaries' }).click();
    await held(page).release(4);
    await expect(panel(page)).toContainText('4 of 19 written');
    await panel(page).getByRole('button', { name: 'Cancel' }).click();

    await expect(panel(page)).toHaveCount(0);
    await expect(said(page)).toHaveText('Generation cancelled. 4 of 19 summaries were kept.');
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
    await expect(notice(page)).toContainText('have not been generated');
    const rest = notice(page).getByRole('button', { name: 'Generate the rest' });
    await expect(rest).toBeFocused();
    // Nothing more arrives once it is cancelled.
    await expect(notice(page)).toContainText('15 summaries have not been generated');
    // The request was abandoned: nothing is left waiting to write.
    await expect.poll(() => held(page).waiting()).toBe(0);

    await rest.click();
    await expect(panel(page)).toBeVisible();
    await held(page).release(15);
    await expect(panel(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    await expect(said(page)).toHaveText(/summaries are ready\.$/);
  });

  test('switching sources stops generation without bringing back the old progress panel', async ({ page }) => {
    await page.goto(hold('first-run'));
    await page.getByRole('button', { name: 'Generate summaries' }).click();
    await held(page).release();
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
    await expect(panel(page)).toBeVisible();

    const options = page.getByRole('button', { name: 'Options' });
    await options.click();
    await page.getByRole('radio', { name: /Institution insights/ }).check();
    await expect(stage(page)).toContainText('19 summaries');
    await expect(panel(page)).toHaveCount(0);

    await page.getByRole('radio', { name: /Therapy insights/ }).check();
    await expect(panel(page)).toHaveCount(0);
    await expect(notice(page)).toBeVisible();
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
  });

  test('generation updates its counts with reduced motion enabled', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(hold('first-run'));
    await page.getByRole('button', { name: 'Generate summaries' }).click();
    const pending = cards(page).locator('.strata-skeleton span').first();
    await expect(pending).toHaveCSS('animation-name', 'none');
    await expect(rounds(page).first().locator('[data-state="todo"]').first()).toHaveCSS('animation-name', 'none');

    const progress = page.getByRole('progressbar', { name: 'Summaries written' });
    expect(await progress.evaluate((element) => getComputedStyle(element, '::-webkit-progress-value').transitionDuration)).toBe('0s');
    await held(page).release();
    await expect(progress).toHaveAttribute('value', '1');
    await panel(page).getByRole('button', { name: 'Cancel' }).click();
  });

  test('a failure says what was kept, and trying again writes only the rest', async ({ page }) => {
    await page.goto(hold('first-run', '&fail=generate'));
    await page.getByRole('button', { name: 'Generate summaries' }).click();
    await held(page).release(6); // five are written, and the sixth fails

    const alert = page.getByRole('alert');
    await expect(alert).toContainText('14 summaries were not written');
    await expect(alert).toContainText('The summary service stopped responding.');
    await expect(alert).toContainText('The 5 summaries that arrived have been kept.');
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Generation stopped');
    await expect(panel(page).getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
    const again = alert.getByRole('button', { name: 'Try again' });
    await expect(again).toBeFocused();

    await again.click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('progressbar', { name: 'Summaries written' })).toHaveAttribute('max', '14');
    await held(page).release(14);
    await expect(panel(page)).toHaveCount(0);
    await expect(said(page)).toHaveText('All 14 summaries are ready.');
    await expect(selected(page)).toHaveText('December 2026');
    await expect(notice(page)).toHaveCount(0);
  });

  test('a failure can be put aside, leaving the range partly generated', async ({ page }) => {
    await page.goto(hold('first-run', '&fail=generate'));
    await page.getByRole('button', { name: 'Generate summaries' }).click();
    await held(page).release(6);
    await page.getByRole('alert').getByRole('button', { name: 'Keep what arrived' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(notice(page)).toContainText('14 summaries have not been generated.');
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'ready');
  });

  test('a partly generated range says what is missing and generates the rest', async ({ page }) => {
    await page.goto(hold('partial'));
    await expect(notice(page)).toContainText('6 summaries have not been generated.');
    await expect(notice(page)).toContainText('3 months, 1 quarter, 1 half-year and 1 year are missing from this range.');
    await expect(card(page, 'month:2026-12')).toHaveAttribute('data-status', 'not-generated');
    await expect(card(page, 'month:2026-12')).toContainText('Not generated yet');
    await expect(dot(page, 'month:2026-12')).toHaveAccessibleName(/not generated yet$/);
    await expect(dot(page, 'month:2026-09')).toHaveAttribute('data-status', 'ready');
    await expect(page.locator('.strata-detail')).toContainText('No summary for December 2026 yet');

    // The reader's place is kept: this is a top-up, not a first sight of the range.
    await dot(page, 'month:2026-10').click();
    await atRest(page);
    await notice(page).getByRole('button', { name: 'Generate the rest' }).click();
    await expect(rounds(page).nth(0)).toContainText('0 of 3');
    await expect(page.getByRole('progressbar', { name: 'Summaries written' })).toHaveAttribute('max', '6');
    await held(page).release(6);
    await expect(panel(page)).toHaveCount(0);
    await expect(notice(page)).toHaveCount(0);
    await expect(selected(page)).toHaveText('October 2026');
    await expect(card(page, 'month:2026-10')).toHaveAttribute('data-status', 'ready');
    await expect(said(page)).toHaveText('All 6 summaries are ready.');
  });

  test('a custom range is generated when asked, shown live, and can be written again', async ({ page }) => {
    await page.goto(hold('ready'));
    await chooseCustom(page, '2026-09-14', '2026-11-02');

    // Ready, not fetched: the exact dates on the one button.
    await expect(stage(page).getByRole('heading')).toHaveText('No summary for these dates yet');
    await expect(stage(page)).toContainText('14 Sep – 2 Nov 2026, 50 days');
    const generate = page.getByRole('button', { name: 'Generate summary for 14 Sep – 2 Nov 2026' });
    await expect(page.locator('.strata-main .strata-button[data-variant="primary"]')).toHaveCount(1);
    await page.waitForTimeout(1200);
    await expect(generate).toBeVisible();
    await expect(cards(page)).toHaveCount(0);

    await generate.click();
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Generating summary');
    await expect(panel(page)).toContainText('Writing the summary for 14 Sep – 2 Nov 2026');
    await expect(panel(page).getByRole('button', { name: 'Cancel' })).toBeVisible();
    await expect(cards(page)).toHaveAttribute('data-status', 'generating');
    await expect(cards(page)).toContainText('Generating');

    await held(page).release();
    await expect(selected(page)).toHaveText('14 Sep – 2 Nov 2026');
    await expect(cards(page)).toHaveAttribute('data-status', 'ready');
    await expect(page.locator('.strata-reading-text p').first()).toContainText('between 14 Sep and 2 Nov 2026');
    await expect(said(page)).toHaveText('The summary is ready.');
    const regenerate = page.getByRole('button', { name: 'Regenerate' });
    await expect(regenerate).toBeVisible();

    // Generated this session: coming back to the same dates shows it at once.
    await rangeControl(page).getByRole('radio', { name: '3 months' }).check();
    await expect(dots(page)).toHaveCount(3);
    await chooseCustom(page, '2026-09-14', '2026-11-02');
    await expect(selected(page)).toHaveText('14 Sep – 2 Nov 2026');
    await expect(cards(page)).toHaveAttribute('data-status', 'ready');
    await expect(stage(page)).toHaveCount(0);

    await regenerate.click();
    await expect(cards(page)).toHaveAttribute('data-status', 'generating');
    await expect(panel(page)).toBeVisible();
    await panel(page).getByRole('button', { name: 'Cancel' }).click();
    // Cancelling a rewrite leaves the summary that was there.
    await expect(cards(page)).toHaveAttribute('data-status', 'ready');
    await expect(selected(page)).toHaveText('14 Sep – 2 Nov 2026');
  });

  test('changing the dates while a custom range is generating cancels it', async ({ page }) => {
    await page.goto(hold('ready'));
    await chooseCustom(page, '2026-09-14', '2026-11-02');
    await page.getByRole('button', { name: 'Generate summary for 14 Sep – 2 Nov 2026' }).click();
    await expect(cards(page)).toHaveAttribute('data-status', 'generating');
    await expect.poll(() => held(page).waiting()).toBe(1);

    const end = page.getByRole('slider', { name: 'Range end' });
    await end.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Generate summary for 14 Sep – 9 Nov 2026' })).toBeVisible();

    // The request for the first dates was abandoned: nothing is left waiting to write for them.
    await expect.poll(() => held(page).waiting()).toBe(0);
    await end.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(page.getByRole('button', { name: 'Generate summary for 14 Sep – 2 Nov 2026' })).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
  });

  test('a range with nothing to summarise says so and leaves the next step to the host', async ({ page }) => {
    await page.goto(at('no-data', 0));
    await expect(stage(page).getByRole('heading')).toHaveText('Nothing to summarise yet');
    await expect(stage(page)).toContainText('Nothing has been recorded from 1 Jan 2026 to 6 Dec 2026');
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Generate/ })).toHaveCount(0);

    // The toolbar still works.
    await rangeControl(page).getByRole('radio', { name: '6 months' }).check();
    await expect(stage(page)).toContainText('Nothing has been recorded from 1 Jul 2026 to 6 Dec 2026');

    // The action is the host's own.
    await stage(page).getByRole('button', { name: 'Add the sample data' }).click();
    await expect(page).toHaveURL(/state=first-run/);
    await expect(stage(page).getByRole('heading')).toHaveText('No summaries for this range yet');
    await expect(stage(page)).toContainText('9 summaries');
  });

  test('the demo starts in each state from the options', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Options' }).click();
    const states = page.getByRole('radiogroup', { name: 'Demo: start state' });
    await expect(states.getByRole('radio', { name: 'All ready' })).toBeChecked();
    // A different start state is a fresh timeline, so the options close with the old one.
    await states.getByRole('radio', { name: 'First run' }).click();
    await expect(page).toHaveURL(/state=first-run/);
    await expect(stage(page).getByRole('heading')).toHaveText('No summaries for this range yet');
  });
});
