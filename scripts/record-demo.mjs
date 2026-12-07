// Records the README animations from the demo app: `npm run record:demo`.
//
// It builds the demo, serves it on a free local port and drives it in Chromium with Playwright,
// one frame at a time. The page runs on a fake clock that moves only when the recorder moves it,
// exactly 1/60 s per frame, and CSS animations and transitions are stepped to the same clock, so
// every frame shows the interface exactly where it is at that moment. The motion is as smooth as
// the interface draws it, however slow the machine is.
// Each clip is encoded with ffmpeg into
//   docs/media/<clip>.mp4   the source video, at 60 fps
//   docs/media/<clip>.gif   the animated image the README embeds (GitHub does not play repository
//                           MP4 files inline, and a GIF needs no player)
// Everything on screen is the fictional demo data, with the date pinned, so a run on any day
// shows the same thing. Edit a scene below, run it again, commit the files it writes.
//
//   npm run record:demo                  every clip
//   npm run record:demo -- generate      only the named clips
//
// Needs ffmpeg on the PATH (`brew install ffmpeg`) and Chromium (`npx playwright install chromium`).
import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mediaDir = join(root, 'docs', 'media');

/** What is recorded: the page is this size, and so is the MP4. */
const VIEWPORT = { width: 1280, height: 800 };
/** Frames per second of the capture and the MP4. */
const FPS = 60;
/**
 * The GIF is smaller than the MP4 so it stays light enough to load in a README. A GIF stores each
 * frame's delay in hundredths of a second, so its rate must divide 100 (20 fps is 5/100 s a frame)
 * and 60 (every third frame), or the frames are shown for uneven times and the motion judders.
 */
const GIF = { width: 800, fps: 20, colors: 64 };
const MAX_GIF_BYTES = 8 * 1024 * 1024;

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------------
// A cursor for the video. The capture shows the page, not the pointer, so the page draws one.
// It also notes the last pointer position and counts wheel turns, so the recorder can tell when
// the page has had an event: Chrome hands moves and wheel turns to the page with its next frame,
// not when they are sent, and a frame captured before that would show the page a step behind.
// ---------------------------------------------------------------------------------------------
function installCursor() {
  window.__pointer = { x: null, y: null, wheels: 0 };
  window.addEventListener('wheel', () => (window.__pointer.wheels += 1), { capture: true, passive: true });
  const arrow =
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24">' +
    '<path d="M4.5 2.5v16.2l4.3-4 2.7 6.2 2.9-1.3-2.7-6.1h6.1z" fill="#fff" stroke="#1c1a17" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const style = document.createElement('style');
  style.textContent = `
    #demo-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0;
      filter:drop-shadow(0 2px 3px rgb(0 0 0 / .35));transition:opacity .25s}
    #demo-cursor[data-on]{opacity:1}
    #demo-cursor svg{display:block;margin:-3px 0 0 -4px;transform-origin:4px 3px;transition:transform .12s}
    #demo-cursor[data-down] svg{transform:scale(.86)}
    .demo-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;
      border-radius:50%;border:3px solid rgb(201 77 20 / .75);background:rgb(201 77 20 / .16);
      animation:demo-ripple .55s ease-out forwards}
    @keyframes demo-ripple{from{transform:scale(.3);opacity:1}to{transform:scale(1.25);opacity:0}}`;
  const cursor = document.createElement('div');
  cursor.id = 'demo-cursor';
  cursor.innerHTML = arrow;
  const mount = () => {
    document.head.append(style);
    document.body.append(cursor);
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
  window.addEventListener(
    'mousemove',
    (event) => {
      window.__pointer.x = event.clientX;
      window.__pointer.y = event.clientY;
      cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      cursor.dataset.on = '';
    },
    true,
  );
  window.addEventListener(
    'mousedown',
    (event) => {
      cursor.dataset.down = '';
      const ripple = document.createElement('div');
      ripple.className = 'demo-ripple';
      ripple.style.left = `${event.clientX}px`;
      ripple.style.top = `${event.clientY}px`;
      document.body.append(ripple);
      setTimeout(() => ripple.remove(), 700);
    },
    true,
  );
  window.addEventListener('mouseup', () => delete cursor.dataset.down, true);
}

/**
 * The rest of the page's clock, run by the recorder once per frame. The fake clock moves timers
 * and `performance.now()`, but its animation frames tick on a grid of their own, out of step with
 * the frames captured, and CSS animations and transitions run on the browser's clock, which it
 * does not reach. So each frame runs the animation-frame callbacks at that frame's time, lets the
 * renders they cause land, and then sets every CSS animation to that time, holding it still in
 * between and finishing it when its time is up so its end events still fire.
 */
function installFrameClock() {
  const paint = window.__paint; // the browser's own animation frame, kept before the fake clock replaced it
  let callbacks = new Map();
  let handle = 0;
  window.requestAnimationFrame = (callback) => {
    handle += 1;
    callbacks.set(handle, callback);
    return handle;
  };
  window.cancelAnimationFrame = (id) => callbacks.delete(id);

  let mutations = 0;
  new MutationObserver(() => (mutations += 1)).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  const turn = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = resolve;
      channel.port2.postMessage(null);
    });
  // React renders, and runs the effects of a render, from messages queued after whatever asked for
  // them. Let messages run until a whole turn passes with nothing on the page changing.
  const quiet = async () => {
    for (let turns = 0; turns < 40; turns += 1) {
      const before = mutations;
      await turn();
      if (mutations === before && turns > 0) return;
    }
  };
  // Resize observers report while the browser draws, so let it draw, and let what they change
  // land, until a drawing changes nothing.
  const drawn = async () => {
    for (let draws = 0; draws < 8; draws += 1) {
      const before = mutations;
      await new Promise((resolve) => paint(resolve));
      await quiet();
      if (mutations === before) return;
    }
  };

  const started = new WeakMap();
  const finished = new WeakSet();
  const stepAnimations = (now) => {
    for (const animation of document.getAnimations()) {
      if (finished.has(animation)) continue;
      if (!started.has(animation)) {
        started.set(animation, now);
        animation.pause();
      }
      const time = now - started.get(animation);
      const end = animation.effect?.getComputedTiming().endTime ?? Infinity;
      if (time >= end) {
        finished.add(animation);
        animation.finish();
      } else {
        animation.currentTime = time;
      }
    }
  };

  window.__frame = async () => {
    await quiet();
    const now = performance.now();
    const due = callbacks;
    callbacks = new Map();
    for (const callback of due.values()) callback(now);
    await quiet();
    await drawn();
    stepAnimations(now);
  };
}

// ---------------------------------------------------------------------------------------------
// The film: the clock moves one frame at a time, and each frame is captured while it is rolling.
// ---------------------------------------------------------------------------------------------
class Film {
  constructor(page, cdp) {
    this.page = page;
    this.cdp = cdp;
    /** Whole milliseconds of fake time since the clock was paused. */
    this.elapsed = 0;
    this.ticks = 0;
    this.frames = 0;
    this.sink = null;
  }

  /** Starts capturing: every frame from here on is written to `sink`, a PNG stream. */
  roll(sink) {
    this.sink = sink;
  }

  /** Moves the clock one frame on, lets the page draw, and captures the frame. */
  async frame() {
    this.ticks += 1;
    const target = Math.round((this.ticks * 1000) / FPS);
    await this.page.clock.runFor(target - this.elapsed);
    this.elapsed = target;
    await this.page.evaluate(() => window.__frame());
    if (!this.sink) return;
    const shot = await this.cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    if (!this.sink.write(Buffer.from(shot.data, 'base64'))) await once(this.sink, 'drain');
    this.frames += 1;
  }

  /** Lets `ms` of time pass. */
  async hold(ms) {
    const until = this.elapsed + ms;
    while (this.elapsed < until - 0.5) await this.frame();
  }

  /** Lets time pass until `check()` is true. */
  async until(check, what, timeout = 60_000) {
    const limit = this.elapsed + timeout;
    while (!(await check())) {
      if (this.elapsed > limit) throw new Error(`waited ${timeout / 1000}s for ${what}`);
      await this.frame();
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Driving the page the way a person would: the pointer glides, it never jumps.
// ---------------------------------------------------------------------------------------------
class Pilot {
  constructor(page, film) {
    this.page = page;
    this.film = film;
    this.at = { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.55 };
    /** Where the pointer was last sent, in whole pixels: the page sees mouse positions as whole pixels. */
    this.sent = null;
    this.wheels = 0;
  }

  /** Waits, in real time, until the page has had the events sent to it. */
  async delivered(check, arg) {
    for (let tries = 0; !(await this.page.evaluate(check, arg)); tries += 1) {
      if (tries > 500) throw new Error('the page did not receive a pointer event');
      await sleep(2);
    }
  }

  /** Puts the pointer at `to` and waits for the page to have the move. */
  async move(to) {
    const x = Math.round(to.x);
    const y = Math.round(to.y);
    if (this.sent?.x === x && this.sent?.y === y) return; // no move, so no event to wait for
    this.sent = { x, y };
    await this.page.mouse.move(x, y);
    await this.delivered((at) => window.__pointer.x === at.x && window.__pointer.y === at.y, { x, y });
  }

  /** Moves the pointer along an eased path, taking `ms`. */
  async glide(to, ms = 800) {
    const from = { ...this.at };
    const frames = Math.max(1, Math.round((ms * FPS) / 1000));
    for (let frame = 1; frame <= frames; frame += 1) {
      const e = easeInOut(frame / frames);
      this.at = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      await this.move(this.at);
      await this.film.frame();
    }
  }

  async centre(locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('cannot aim at an element that is not on screen');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async press() {
    await this.page.mouse.down();
    await this.film.hold(140);
  }

  async release() {
    await this.film.hold(180);
    await this.page.mouse.up();
  }

  /** Glides to an element and clicks it. */
  async click(locator, { ms = 800, at } = {}) {
    const target = at ?? (await this.centre(locator));
    await this.glide(target, ms);
    await this.film.hold(160);
    await this.page.mouse.down();
    await this.film.hold(110);
    await this.page.mouse.up();
  }

  /** Presses, drags to `to` and lets go: the hold is steady so nothing is flung on release. */
  async drag(to, { ms = 1200 } = {}) {
    await this.press();
    await this.glide(to, ms);
    await this.release();
  }

  /** Types like a person, one key at a time. */
  async type(text, every = 130) {
    for (const key of text) {
      await this.page.keyboard.type(key);
      await this.film.hold(every);
    }
  }

  /** Turns the wheel a little each frame, over a spot, until `done` says to stop. Positive scrolls down. */
  async wheel(deltaY, done, { limit = 240 } = {}) {
    for (let turn = 0; turn < limit && !(await done()); turn += 1) {
      await this.page.mouse.wheel(0, deltaY);
      this.wheels += 1;
      await this.delivered((count) => window.__pointer.wheels >= count, this.wheels);
      await this.film.frame();
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The component, as the clips need to talk about it.
// ---------------------------------------------------------------------------------------------
const view = (page) => ({
  row: page.locator('.strata-row-viewport'),
  window: page.locator('.strata-window'),
  cards: page.locator('.strata-layer[data-phase="current"] .strata-card'),
  generation: page.locator('.strata-generation'),
  slider: page.getByRole('slider', { name: 'Zoom level' }),
});

/** Lets time pass until the row stops moving: whole cards in place and no level on its way out. */
async function settle(film) {
  let before = '';
  await film.until(async () => {
    const now = await film.page.evaluate(() => {
      const layer = document.querySelector('.strata-layer[data-phase="current"]');
      if (!layer || document.querySelector('.strata-layer[data-phase="leaving"]')) return 'moving';
      const style = getComputedStyle(layer);
      const first = Number(style.getPropertyValue('--first'));
      if (Math.abs(first - Math.round(first)) > 0.0001) return 'moving';
      return `${layer.dataset.level} ${first} ${style.getPropertyValue('--slot')}`;
    });
    const still = now !== 'moving' && now === before;
    before = now;
    return still;
  }, 'the timeline to come to rest');
}

/** Lets time pass until every animation that ends has ended, so a clip starts with the page at rest. */
const still = (film) =>
  film.until(
    () =>
      film.page.evaluate(() =>
        document.getAnimations().every((animation) => animation.playState === 'finished' || animation.effect?.getComputedTiming().endTime === Infinity),
      ),
    'the page to come to rest',
  );

/** Lets time pass until the first summary has loaded, the fonts are in and the page is at rest. */
async function ready(film) {
  await film.until(
    () =>
      film.page.evaluate(
        () => document.fonts.status === 'loaded' && Boolean(document.querySelector('.strata-reading h3:not(.strata-pending-title)')),
      ),
    'the first summary',
  );
  await settle(film);
  await still(film);
}

const visible = (locator) => () => locator.isVisible();
const gone = (locator) => async () => (await locator.count()) === 0;

/**
 * Every value of the zoom slider and the level it shows, worked out on a page of its own before
 * the recording so the scene can aim at a level rather than at a guessed position.
 */
async function zoomStops(browser, url) {
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  try {
    await page.goto(url);
    const slider = page.getByRole('slider', { name: 'Zoom level' });
    await page.waitForSelector('.strata-reading h3:not(.strata-pending-title)');
    const max = Number(await slider.getAttribute('max'));
    const home = Number(await slider.inputValue());
    await slider.focus();
    await page.keyboard.press('Home');
    const stops = [];
    for (let value = 0; value <= max; value += 1) {
      if (value > 0) await page.keyboard.press('ArrowRight');
      await page.waitForFunction((wanted) => Number(document.querySelector('.strata-slider')?.value) === wanted, value);
      await page.waitForTimeout(700); // the glide and the change of level
      stops.push({ value, level: await page.locator('.strata-row-viewport').getAttribute('data-level') });
    }
    return { max, home, stops };
  } finally {
    await page.close();
  }
}

/** `?speed` scales the demo's simulated waits (below 1 is faster); the date is pinned. */
const demoUrl = (base, params = {}) => {
  const query = new URLSearchParams({ today: '2026-12-06', store: '0', ...params });
  return `${base}/?${query}`;
};

// ---------------------------------------------------------------------------------------------
// The clips. `setup` brings the page to its first frame off camera; `scene` is what is recorded.
// ---------------------------------------------------------------------------------------------
const clips = [
  {
    name: 'walkthrough',
    // Zoom out a layer at a time, from months to quarters, half-years and the year, holding on
    // each long enough to read it, and back in; drag the timeline, read a period, then watch a
    // first run fill in from nothing.
    url: (base) => demoUrl(base, { dataset: 'wealth', speed: '0.22' }),
    async prepare(browser, base) {
      return { zoom: await zoomStops(browser, this.url(base)) };
    },
    setup: (film) => ready(film),
    async scene({ page, film, pilot, prepared }) {
      const v = view(page);
      const { zoom } = prepared;
      await film.hold(900);

      // The slider value that shows a level: the widest view of that level, so all of it is on screen.
      const valueOf = (level) => {
        const values = zoom.stops.filter((stop) => stop.level === level).map((stop) => stop.value);
        if (values.length === 0) throw new Error(`the zoom never shows the ${level} level`);
        return Math.min(...values);
      };
      const track = await v.slider.boundingBox();
      const at = (value) => ({ x: track.x + 8 + (value / zoom.max) * (track.width - 16), y: track.y + track.height / 2 });

      // Zoom out by the slider, one layer at a time: quarters, half-years, the year.
      await pilot.glide(at(zoom.home), 900);
      await pilot.press();
      await pilot.glide(at(valueOf('quarter')), 1300);
      await settle(film);
      await film.hold(1500);
      await pilot.glide(at(valueOf('half')), 800);
      await settle(film);
      await film.hold(1500);
      await pilot.glide(at(valueOf('year')), 800);
      await settle(film);
      await film.hold(1600);
      // And back in, through the same layers, to where it started.
      await pilot.glide(at(valueOf('half')), 700);
      await settle(film);
      await film.hold(700);
      await pilot.glide(at(valueOf('quarter')), 700);
      await settle(film);
      await film.hold(700);
      await pilot.glide(at(zoom.home), 900);
      await settle(film);
      await pilot.release();
      await film.hold(500);

      // Drag the window on the timeline back through the year.
      const box = await v.window.boundingBox();
      const step = box.width / 4;
      await pilot.glide({ x: box.x + box.width / 2 + 10, y: box.y + box.height - 6 }, 800);
      await pilot.drag({ x: box.x + box.width / 2 + 10 - step * 3, y: box.y + box.height - 6 }, { ms: 1100 });
      await settle(film);
      await film.hold(600);

      // Select a period: its summary opens below.
      const picked = v.cards.filter({ hasText: /^Jun 2026/ }).first();
      await pilot.click(picked.getByRole('button').first(), { ms: 900 });
      await film.until(
        () => page.evaluate(() => document.querySelector('.strata-detail-title h2')?.textContent === 'June 2026'),
        'the June summary',
      );
      await film.hold(1600);

      // Then a first run: nothing is written yet, one button writes all of it.
      await pilot.click(page.getByRole('button', { name: 'Options' }), { ms: 800 });
      await film.hold(300);
      await pilot.glide({ x: 1050, y: 520 }, 700);
      const start = page.getByRole('radiogroup', { name: 'Demo: start state' });
      await pilot.wheel(14, async () => (await start.boundingBox()).y + 60 < VIEWPORT.height);
      await film.hold(300);
      await pilot.click(start.getByText('First run'), { ms: 700 });
      await film.until(visible(page.getByRole('button', { name: 'Generate summaries' })), 'the guided start');
      await page.keyboard.press('Escape');
      await film.hold(1100);
      await pilot.click(page.getByRole('button', { name: 'Generate summaries' }), { ms: 800 });
      await film.until(visible(v.generation), 'the generation to start');
      await film.until(gone(v.generation), 'the generation to finish');
      await film.hold(1800);
    },
  },
  {
    name: 'generate',
    // A first run, from the guided start to a full timeline, through a failure part-way: what
    // arrived is kept, and trying again writes only the rest.
    url: (base) => demoUrl(base, { dataset: 'support', state: 'first-run', fail: 'generate', speed: '0.5' }),
    setup: async (film) => {
      await film.until(visible(film.page.getByRole('button', { name: 'Generate summaries' })), 'the guided start');
      await film.until(() => film.page.evaluate(() => document.fonts.status === 'loaded'), 'the fonts');
      await still(film);
    },
    async scene({ page, film, pilot }) {
      const v = view(page);
      await pilot.glide({ x: 640, y: 330 }, 700);
      await film.hold(2200);
      await pilot.click(page.getByRole('button', { name: 'Generate summaries' }), { ms: 1200 });
      await film.until(visible(v.generation), 'the generation to start');
      const alert = page.getByRole('alert');
      await film.until(visible(alert), 'the failure');
      await film.hold(2600);
      await pilot.click(alert.getByRole('button', { name: 'Try again' }), { ms: 1000 });
      await film.until(gone(v.generation), 'the generation to finish');
      await film.hold(2200);
    },
  },
  {
    name: 'custom-range',
    // Any dates, one summary: choose the dates, generate it, read it.
    url: (base) => demoUrl(base, { dataset: 'retail', speed: '1' }),
    setup: (film) => ready(film),
    async scene({ page, film, pilot }) {
      const v = view(page);
      await film.hold(600);
      await pilot.click(page.getByRole('button', { name: 'Custom' }), { ms: 1000 });
      const from = page.getByRole('textbox', { name: 'From' });
      const to = page.getByRole('textbox', { name: 'To' });
      await film.until(visible(from), 'the custom range form');
      await pilot.click(from, { ms: 700, at: { ...(await pilot.centre(from)), x: (await pilot.centre(from)).x - 50 } });
      await pilot.type('09142026');
      await film.hold(300);
      await pilot.click(to, { ms: 600, at: { ...(await pilot.centre(to)), x: (await pilot.centre(to)).x - 50 } });
      await pilot.type('11022026');
      await film.hold(500);
      await pilot.click(page.getByRole('button', { name: 'Show this range' }), { ms: 800 });
      const generate = page.getByRole('button', { name: /^Generate summary for/ });
      await film.until(visible(generate), 'the range to open');
      await film.hold(1800);
      await pilot.click(generate, { ms: 1000 });
      await film.until(visible(v.generation), 'the generation to start');
      await film.until(gone(v.generation), 'the generation to finish');
      await film.hold(2800);
    },
  },
];

// ---------------------------------------------------------------------------------------------
// Recording and encoding.
// ---------------------------------------------------------------------------------------------
function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command} failed:\n${result.stderr}`);
  return result;
}

/** An ffmpeg process that takes PNG frames on stdin and keeps them losslessly in `file`. */
function frameSink(file) {
  const ffmpeg = spawn(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
      '-c:v', 'libx264rgb', '-preset', 'ultrafast', '-crf', '0', file],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = once(ffmpeg, 'close').then(([code]) => {
    if (code !== 0) throw new Error(`ffmpeg exited with ${code} while writing ${file}`);
  });
  return { stream: ffmpeg.stdin, close: () => (ffmpeg.stdin.end(), done) };
}

function encode(source, name) {
  const mp4 = join(mediaDir, `${name}.mp4`);
  run('ffmpeg', [
    '-y', '-i', source,
    '-vf', 'format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-r', String(FPS),
    '-movflags', '+faststart', '-an', mp4,
  ]);

  // A palette built from this clip, and a diff-based dither, keep the flat colours of the
  // interface clean at a small size.
  const gif = join(mediaDir, `${name}.gif`);
  const filters = `fps=${GIF.fps},scale=${GIF.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${GIF.colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
  run('ffmpeg', ['-y', '-i', source, '-filter_complex', filters, '-loop', '0', gif]);
  const bytes = statSync(gif).size;
  if (bytes > MAX_GIF_BYTES) throw new Error(`${name}.gif is ${(bytes / 1e6).toFixed(1)} MB, over the ${MAX_GIF_BYTES / 1e6} MB budget`);
  return { mp4, gif, bytes };
}

async function record(browser, base, clip, scratch) {
  const prepared = clip.prepare ? await clip.prepare(browser, base) : {};
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  });
  await context.addInitScript(installCursor);
  await context.addInitScript(() => (window.__paint = window.requestAnimationFrame.bind(window)));
  const page = await context.newPage();
  // The clock stands still from the start: nothing on the page moves unless a frame moves it.
  await page.clock.install({ time: new Date('2026-12-06T09:00:00') });
  await page.clock.pauseAt(new Date('2026-12-06T09:00:01'));
  await context.addInitScript(installFrameClock); // after the fake clock, to replace its animation frames
  const film = new Film(page, await context.newCDPSession(page));
  const pilot = new Pilot(page, film);
  const file = join(scratch, `${clip.name}.mkv`);
  const sink = frameSink(file);
  try {
    // Loading runs on the fake clock too, so the page has to be ticked until it has drawn.
    await page.goto(clip.url(base), { waitUntil: 'commit' });
    await film.until(() => page.evaluate(() => Boolean(document.querySelector('.strata'))), 'the page');
    await clip.setup(film);
    film.roll(sink.stream);
    await clip.scene({ page, film, pilot, prepared });
  } catch (error) {
    await page.screenshot({ path: join(tmpdir(), 'strata-record-failure.png') });
    process.stderr.write(`screenshot: ${join(tmpdir(), 'strata-record-failure.png')}\n`);
    await sink.close().catch(() => {}); // the scene's error is the one to report
    await context.close();
    throw error;
  }
  await sink.close();
  await context.close();
  return { file, seconds: film.frames / FPS };
}

async function main() {
  const wanted = process.argv.slice(2);
  const chosen = wanted.length ? clips.filter((clip) => wanted.includes(clip.name)) : clips;
  if (chosen.length === 0) throw new Error(`no clip named ${wanted.join(', ')}; the clips are ${clips.map((c) => c.name).join(', ')}`);
  if (spawnSync('ffmpeg', ['-version']).status !== 0) throw new Error('ffmpeg is not installed (brew install ffmpeg)');

  const scratch = mkdtempSync(join(tmpdir(), 'strata-record-'));
  mkdirSync(mediaDir, { recursive: true });
  const outDir = join(scratch, 'demo');
  await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
  const server = await preview({ root, logLevel: 'warn', build: { outDir }, preview: { host: '127.0.0.1', port: 4630, strictPort: false } });
  const base = server.resolvedUrls.local[0].replace(/\/$/, '');
  // Wheel scrolling jumps rather than animating on the browser's own clock, so the scene scrolls
  // a little each frame instead.
  const browser = await chromium.launch({ args: ['--disable-smooth-scrolling'] });
  try {
    for (const clip of chosen) {
      process.stdout.write(`recording ${clip.name} ...\n`);
      const { file, seconds } = await record(browser, base, clip, scratch);
      const out = encode(file, clip.name);
      process.stdout.write(
        `  ${clip.name}: ${seconds.toFixed(1)}s, mp4 ${(statSync(out.mp4).size / 1e6).toFixed(2)} MB, gif ${(out.bytes / 1e6).toFixed(2)} MB\n`,
      );
    }
  } finally {
    await browser.close();
    await server.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exit(1);
});
