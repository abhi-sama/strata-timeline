// Records the README animations from the demo app: `npm run record:demo`.
//
// It builds the demo, serves it on a free local port, drives it in Chromium with Playwright while
// the page is recorded to video, then cuts each clip with ffmpeg into
//   docs/media/<clip>.mp4   the source video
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
import { spawnSync } from 'node:child_process';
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
/** The GIF is smaller than the MP4 so it stays light enough to load in a README. */
const GIF = { width: 800, fps: 12, colors: 64 };
const MAX_GIF_BYTES = 8 * 1024 * 1024;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ---------------------------------------------------------------------------------------------
// A cursor for the video. Playwright records the page, not the pointer, so the page draws one.
// ---------------------------------------------------------------------------------------------
function installCursor() {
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

// ---------------------------------------------------------------------------------------------
// Driving the page the way a person would: the pointer glides, it never jumps.
// ---------------------------------------------------------------------------------------------
class Pilot {
  constructor(page) {
    this.page = page;
    this.at = { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.55 };
  }

  /** Moves the pointer along an eased path, taking `ms` of real time. */
  async glide(to, ms = 800) {
    const from = { ...this.at };
    const started = Date.now();
    for (;;) {
      const t = Math.min(1, (Date.now() - started) / ms);
      const e = easeInOut(t);
      this.at = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      await this.page.mouse.move(this.at.x, this.at.y);
      if (t >= 1) break;
      await sleep(8);
    }
  }

  async centre(locator) {
    const box = await locator.boundingBox();
    if (!box) throw new Error('cannot aim at an element that is not on screen');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** Glides to an element and clicks it. */
  async click(locator, { ms = 800, at } = {}) {
    const target = at ?? (await this.centre(locator));
    await this.glide(target, ms);
    await sleep(160);
    await this.page.mouse.down();
    await sleep(110);
    await this.page.mouse.up();
  }

  /** Presses, drags to `to` and lets go: the hold is steady so nothing is flung on release. */
  async drag(to, { ms = 1200 } = {}) {
    await this.page.mouse.down();
    await sleep(140);
    await this.glide(to, ms);
    await sleep(220);
    await this.page.mouse.up();
  }

  /** Turns the wheel in small steps, over a spot, until `done` says to stop. Positive zooms out. */
  async wheel(deltaY, done, { limit = 160, every = 22 } = {}) {
    for (let turn = 0; turn < limit && !(await done()); turn += 1) {
      await this.page.mouse.wheel(0, deltaY);
      await sleep(every);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The component, as the clips need to talk about it.
// ---------------------------------------------------------------------------------------------
const view = (page) => ({
  row: page.locator('.strata-row-viewport'),
  level: () => page.locator('.strata-row-viewport').getAttribute('data-level'),
  window: page.locator('.strata-window'),
  card: (id) => page.locator(`.strata-layer[data-phase="current"] .strata-card[data-period^="${id}"]`),
  cards: page.locator('.strata-layer[data-phase="current"] .strata-card'),
  selected: page.locator('.strata-detail-title h2'),
  generation: page.locator('.strata-generation'),
});

/** Waits for the row to stop moving: whole cards in place and no level on its way out. */
async function settle(page) {
  const layer = page.locator('.strata-layer[data-phase="current"]');
  let before = '';
  for (let tries = 0; tries < 120; tries += 1) {
    const now = await layer.evaluate((element) => {
      const style = getComputedStyle(element);
      const first = Number(style.getPropertyValue('--first'));
      const whole = Math.abs(first - Math.round(first)) < 0.0001;
      return `${element.dataset.level} ${first} ${style.getPropertyValue('--slot')} ${whole}`;
    });
    const leaving = await page.locator('.strata-layer[data-phase="leaving"]').count();
    if (now === before && now.endsWith('true') && leaving === 0) return;
    before = now;
    await sleep(90);
  }
  throw new Error('the timeline did not come to rest');
}

/** `?speed` scales the demo's simulated waits (below 1 is faster); the date is pinned. */
const demoUrl = (base, params = {}) => {
  const query = new URLSearchParams({ today: '2026-12-06', store: '0', ...params });
  return `${base}/?${query}`;
};

async function ready(page) {
  await page.waitForSelector('.strata-reading h3:not(.strata-pending-title)');
  await settle(page);
}

// ---------------------------------------------------------------------------------------------
// The clips. Each `scene` runs after the page has loaded and `mark()` says where the video starts.
// ---------------------------------------------------------------------------------------------
const clips = [
  {
    name: 'walkthrough',
    // Zoom out through every layer and back, drag the timeline, read two periods, then watch a
    // first run fill in from nothing.
    url: (base) => demoUrl(base, { dataset: 'wealth', speed: '0.22' }),
    async scene(page, pilot, pause) {
      const v = view(page);
      await ready(page);
      await pause(800);

      // Zoom by dragging the slider: out through the quarters and half-years to a year, then back.
      const slider = page.getByRole('slider', { name: 'Zoom level' });
      const track = await slider.boundingBox();
      const at = (fraction) => ({ x: track.x + 8 + fraction * (track.width - 16), y: track.y + track.height / 2 });
      const home = await slider.evaluate((el) => (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)));
      await pilot.glide(at(home), 900);
      await pilot.drag(at(0), { ms: 3000 });
      await settle(page);
      await pause(900);
      await pilot.glide(at(0), 100);
      await pilot.drag(at(home), { ms: 2000 });
      await settle(page);
      await pause(400);
      // Drag the window on the timeline back through the year.
      const box = await v.window.boundingBox();
      const step = box.width / 4;
      await pilot.glide({ x: box.x + box.width / 2 + 10, y: box.y + box.height - 6 }, 800);
      await pilot.drag({ x: box.x + box.width / 2 + 10 - step * 3, y: box.y + box.height - 6 }, { ms: 1100 });
      await settle(page);
      await pause(600);

      // Select a period: its summary opens below.
      const picked = v.cards.filter({ hasText: /^Jun 2026/ }).first();
      await pilot.click(picked.getByRole('button').first(), { ms: 900 });
      await page.waitForFunction(() => document.querySelector('.strata-detail-title h2')?.textContent === 'June 2026');
      await pause(1600);

      // Then a first run: nothing is written yet, one button writes all of it.
      await pilot.click(page.getByRole('button', { name: 'Options' }), { ms: 800 });
      await pause(300);
      await pilot.glide({ x: 1050, y: 520 }, 700);
      const start = page.getByRole('radiogroup', { name: 'Demo: start state' });
      await pilot.wheel(70, async () => (await start.boundingBox()).y + 60 < VIEWPORT.height, { every: 30 });
      await pause(300);
      await pilot.click(start.getByText('First run'), { ms: 700 });
      await page.getByRole('button', { name: 'Generate summaries' }).waitFor();
      await page.keyboard.press('Escape');
      await pause(1100);
      await pilot.click(page.getByRole('button', { name: 'Generate summaries' }), { ms: 800 });
      await v.generation.waitFor();
      await v.generation.waitFor({ state: 'detached', timeout: 60_000 });
      await pause(1800);
    },
  },
  {
    name: 'generate',
    // A first run, from the guided start to a full timeline, through a failure part-way: what
    // arrived is kept, and trying again writes only the rest.
    url: (base) => demoUrl(base, { dataset: 'support', state: 'first-run', fail: 'generate', speed: '0.5' }),
    async scene(page, pilot, pause) {
      const v = view(page);
      await page.getByRole('button', { name: 'Generate summaries' }).waitFor();
      await pilot.glide({ x: 640, y: 330 }, 700);
      await pause(2200);
      await pilot.click(page.getByRole('button', { name: 'Generate summaries' }), { ms: 1200 });
      await v.generation.waitFor();
      const alert = page.getByRole('alert');
      await alert.waitFor({ timeout: 60_000 });
      await pause(2600);
      await pilot.click(alert.getByRole('button', { name: 'Try again' }), { ms: 1000 });
      await v.generation.waitFor({ state: 'detached', timeout: 60_000 });
      await pause(2200);
    },
  },
  {
    name: 'custom-range',
    // Any dates, one summary: choose the dates, generate it, read it.
    url: (base) => demoUrl(base, { dataset: 'retail', speed: '1' }),
    async scene(page, pilot, pause) {
      const v = view(page);
      await ready(page);
      await pause(600);
      await pilot.click(page.getByRole('button', { name: 'Custom' }), { ms: 1000 });
      const from = page.getByRole('textbox', { name: 'From' });
      const to = page.getByRole('textbox', { name: 'To' });
      await pilot.click(from, { ms: 700, at: { ...(await pilot.centre(from)), x: (await pilot.centre(from)).x - 50 } });
      await page.keyboard.type('09142026', { delay: 130 });
      await pause(300);
      await pilot.click(to, { ms: 600, at: { ...(await pilot.centre(to)), x: (await pilot.centre(to)).x - 50 } });
      await page.keyboard.type('11022026', { delay: 130 });
      await pause(500);
      await pilot.click(page.getByRole('button', { name: 'Show this range' }), { ms: 800 });
      await page.getByRole('button', { name: /^Generate summary for/ }).waitFor();
      await pause(1800);
      await pilot.click(page.getByRole('button', { name: /^Generate summary for/ }), { ms: 1000 });
      await v.generation.waitFor();
      await v.generation.waitFor({ state: 'detached', timeout: 60_000 });
      await pause(2800);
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

function encode(source, name, trimStart, trimEnd) {
  const cut = ['-ss', trimStart.toFixed(2), '-t', (trimEnd - trimStart).toFixed(2), '-i', source];
  const mp4 = join(mediaDir, `${name}.mp4`);
  run('ffmpeg', [
    '-y', ...cut,
    '-vf', 'fps=30,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20',
    '-movflags', '+faststart', '-an', mp4,
  ]);

  // A palette built from this clip, and a diff-based dither, keep the flat colours of the
  // interface clean at a small size.
  const gif = join(mediaDir, `${name}.gif`);
  const filters = `fps=${GIF.fps},scale=${GIF.width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${GIF.colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
  run('ffmpeg', ['-y', '-i', mp4, '-filter_complex', filters, '-loop', '0', gif]); // from the cut MP4: no second trim
  const bytes = statSync(gif).size;
  if (bytes > MAX_GIF_BYTES) throw new Error(`${name}.gif is ${(bytes / 1e6).toFixed(1)} MB, over the ${MAX_GIF_BYTES / 1e6} MB budget`);
  return { mp4, gif, bytes };
}

async function record(browser, base, clip, scratch) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    recordVideo: { dir: scratch, size: VIEWPORT },
  });
  await context.addInitScript(installCursor);
  const page = await context.newPage();
  const began = Date.now();
  const pilot = new Pilot(page);
  const pause = (ms) => sleep(ms);
  await page.goto(clip.url(base));
  // The clip starts once the page has drawn, and ends a beat after the last action.
  await page.waitForSelector('.strata');
  const from = (Date.now() - began) / 1000 + 0.15;
  try {
    await clip.scene(page, pilot, pause);
  } catch (error) {
    await page.screenshot({ path: join(tmpdir(), 'strata-record-failure.png') });
    process.stderr.write(`screenshot: ${join(tmpdir(), 'strata-record-failure.png')}\n`);
    throw error;
  }
  const to = (Date.now() - began) / 1000;
  const video = page.video();
  await context.close(); // finishes the video file
  const file = await video.path();
  return { file, from, to };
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
  const browser = await chromium.launch();
  try {
    for (const clip of chosen) {
      process.stdout.write(`recording ${clip.name} ...\n`);
      const { file, from, to } = await record(browser, base, clip, scratch);
      const out = encode(file, clip.name, from, to);
      const seconds = (to - from).toFixed(1);
      process.stdout.write(
        `  ${clip.name}: ${seconds}s, mp4 ${(statSync(out.mp4).size / 1e6).toFixed(2)} MB, gif ${(out.bytes / 1e6).toFixed(2)} MB\n`,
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
