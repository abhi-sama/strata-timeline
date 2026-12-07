# Strata Timeline

Strata Timeline is a React component for reading and comparing summaries over time. Each period has a card with a headline, sentiment, themes, and measures. Select a card to read the full summary and see what changed.

The host supplies the summaries and measures. Advisers can review client sentiment, analysts can follow estimate revisions, support teams can track ticket patterns, retailers can compare store performance, and medical affairs teams can review field insights. The recordings and screenshots below use fictional data.

![A walkthrough of the timeline: zooming out a layer at a time from the months to the quarters, half-years and the year and back in, dragging the timeline, reading the summary of a period, and generating the summaries of a first run](docs/media/walkthrough.gif)

[![The launch video: zoom out and every card becomes a quarter, then a half-year, then a year; pick a period; start from nothing and one button writes all 19 summaries](docs/media/launch/brag.jpg)](docs/media/launch/brag.mp4)

The animation at the top is the demo ([MP4](docs/media/walkthrough.mp4)). Under it is the 20-second launch video, with sound: [watch it](docs/media/launch/brag.mp4).

## Why the name

*Strata* are layers. Monthly summaries roll up into quarters, quarters into half-years, and half-years into years. Zoom out to move up a layer and see a longer period, or zoom in to move down and see more detail. The timeline is the line you move along to find a period at the current layer.

## Install

```sh
npm install strata-timeline
```

React and React DOM 19.2 or later are peer dependencies; install them if the app does not have them. The package brings `@radix-ui/react-popover` with it. It ships ES modules, type declarations and two stylesheets, and its JavaScript imports no CSS, so it loads in plain Node, server rendering and test runners. Styles are imported by your app, with any bundler that resolves `exports` and CSS imports (Vite, webpack, Next.js and similar). In Next.js, see [Next.js](#nextjs).

The two web fonts are optional. To use them, install them next to the package:

```sh
npm install @fontsource-variable/archivo @fontsource-variable/source-serif-4
```

## Quick start

Import the component and its stylesheet once, and give the component a parent with a height: it fills its parent. The fonts import is optional: leave it out, and skip the font packages, and the component falls back to your system fonts.

```tsx
import { StrataTimeline, type SummaryLoader } from 'strata-timeline';
import 'strata-timeline/styles.css';
import 'strata-timeline/fonts.css'; // optional: Archivo and Source Serif 4, needs the two font packages

const loadSummaries: SummaryLoader = async ({ periods, signal }) => {
  const response = await fetch('/api/summaries', {
    method: 'POST',
    body: JSON.stringify(periods.map(({ id, start, end, level }) => ({ id, start, end, level }))),
    signal,
  });
  return response.json(); // PeriodSummary[]
};

export function Page() {
  return (
    <div style={{ height: '100dvh' }}>
      <StrataTimeline onRequestSummaries={loadSummaries} />
    </div>
  );
}
```

The sections below cover [props](#props), the [data contract](#data-contract) and the [implementation guide](docs/IMPLEMENTATION-GUIDE.md) for generating and storing summaries from your own records. A coding agent can do the integration with the [agent skill](#agent-skill).

## Next.js

Next.js 16 or later, because the component needs React 19.2. The JavaScript starts with a `"use client"` directive, so the component imports straight into a Server Component with no wrapper.

**App Router.** Import the stylesheet once in the root layout, and the component wherever you use it:

```tsx
// app/layout.tsx
import 'strata-timeline/styles.css';
import 'strata-timeline/fonts.css'; // optional, needs the two font packages
```

```tsx
// app/page.tsx
import { Suspense } from 'react';
import { StrataTimeline, type SummaryLoader } from 'strata-timeline';

const loadSummaries: SummaryLoader = async (request) => {
  'use server';
  return []; // read PeriodSummary[] for request.periods from your store
};

export default function Page() {
  return (
    <div style={{ height: '100dvh' }}>
      <Suspense>
        <StrataTimeline onRequestSummaries={loadSummaries} />
      </Suspense>
    </div>
  );
}
```

- A Server Component can pass the component only a Server Action as a callback. Any other function (`onSelect`, `emptyAction` as a function and so on) needs a small file of your own that starts with `"use client"`.
- The `<Suspense>` is needed when `cacheComponents` is on, which `create-next-app` sets by default: with no `today` prop the component reads the current date while rendering.

**Pages Router.** Import the stylesheets in `pages/_app.tsx`, and use the component in a page as in [Quick start](#quick-start).

## Gallery

Choose a fictional source under **Options → Source**, or open it using the `dataset` parameter shown below.

| Source | Light | Dark |
| --- | --- | --- |
| **Wealth management** · `dataset=wealth`<br>For relationship managers tracking household concerns, retirement planning, and net flows. | ![Wealth management in light mode](docs/screenshots/gallery-wealth-light.png) | ![Wealth management in dark mode](docs/screenshots/gallery-wealth-dark.png) |
| **Equity research** · `dataset=research`<br>For analysts reviewing earnings estimate revisions and coverage of the heat-cell ferry sector. | ![Equity research in light mode](docs/screenshots/gallery-research-light.png) | ![Equity research in dark mode](docs/screenshots/gallery-research-dark.png) |
| **Customer support** · `dataset=support`<br>For support leads monitoring ticket volume, resolution time, and customer satisfaction. | ![Customer support in light mode](docs/screenshots/gallery-support-light.png) | ![Customer support in dark mode](docs/screenshots/gallery-support-dark.png) |
| **Retail operations** · `dataset=retail`<br>For district managers reviewing footfall, basket size, staffing, and stock-outs. | ![Retail operations in light mode](docs/screenshots/gallery-retail-light.png) | ![Retail operations in dark mode](docs/screenshots/gallery-retail-dark.png) |
| **Therapy insights** · `dataset=therapy`<br>For field medical teams tracking the questions clinicians ask about a therapy. | ![Therapy insights in light mode](docs/screenshots/gallery-therapy-light.png) | ![Therapy insights in dark mode](docs/screenshots/gallery-therapy-dark.png) |
| **Institution insights** · `dataset=institution`<br>For field medical teams following formulary decisions, care pathways, and research at a hospital. | ![Institution insights in light mode](docs/screenshots/gallery-institution-light.png) | ![Institution insights in dark mode](docs/screenshots/gallery-institution-dark.png) |

A first run starts from nothing: the guided start says what will be written, then the cards fill in as each summary arrives. Here the generation fails part-way, keeps what arrived, and *Try again* writes only the rest. [MP4](docs/media/generate.mp4)

![A first run: what will be generated, the progress by round while the cards fill in, a failure part-way that keeps the five summaries that arrived, and Try again writing the rest](docs/media/generate.gif)

![Customer support on an iPad-size portrait viewport](docs/screenshots/gallery-support-ipad-portrait.png)

## Run the demo

Requires Node 22 or later (20.19 and up also works).

```sh
npm install
npm run dev
```

Open the address Vite prints (http://localhost:5173 by default). The page is the component alone, edge to edge.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest): dates, hierarchy, zoom, sentiment, availability and generation, demo data |
| `npm run test:e2e` | Browser tests (Playwright) against the built demo. First run: `npx playwright install chromium` |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint |
| `npm run build` | Type-checks and builds the demo into `dist/` |
| `npm run record:demo` | Records the animations above from the demo into `docs/media/` (an MP4 and a GIF for each). Needs `ffmpeg` and Chromium; run it again after a change to the interface |

### Demo URL parameters

| Parameter | Effect |
| --- | --- |
| `dataset=wealth` | Open a sample source by its identifier from the [gallery](#gallery). Also switchable in Options |
| `today=2026-12-06` | Pin the current date |
| `state=first-run` | Where the demo starts: `ready` (the default), `first-run`, `partial` or `no-data`. Also in Options |
| `speed=0` | Answer without the simulated delay (`speed=3` is three times slower) |
| `fail=1` | Fail the first request, to see the error state |
| `fail=generate` | Fail the first generation part-way, to see what is kept and the retry |
| `theme=dark` | Start in a theme: `system`, `light` or `dark` |
| `palette=cobalt` | Swap the palette through tokens |
| `store=0` | Do not remember options between visits |

### Demo start states

Nothing in the demo calls a model or a server. A mock source stands in for a summarising service: it writes one summary at a time, the months first, then the quarters, half-years and year built from them, at about a second each (around 20 seconds for a year, a few seconds for a custom range).

| Open | What you see |
| --- | --- |
| `/` | Every summary of the range exists, as a returning reader finds it |
| `/?state=first-run` | There is data and no summary yet: the guided start, then *Generate summaries* and the live progress |
| `/?state=first-run&fail=generate` | The same, and the first generation fails part-way: what arrived is kept, *Try again* writes the rest |
| `/?state=partial` | The last three months are missing: a notice says which periods, and *Generate the rest* writes them |
| `/?state=no-data` | Nothing has been recorded: the empty state, with the host's own action |
| `/` then *Custom* | Choose dates and select *Generate summary for …*. Once the summary arrives, choose *Regenerate* to refresh it. |

A custom range is one summary for exactly the dates chosen. The range waits with one button, shows the summary being written, and offers *Regenerate* once it is there. [MP4](docs/media/custom-range.mp4)

![Choosing custom dates, generating the summary for them, and reading it](docs/media/custom-range.gif)

| Nothing to summarise | Partly generated |
| --- | --- |
| ![Nothing to summarise](docs/screenshots/state-no-data.png) | ![A partly generated range](docs/screenshots/state-partial.png) |

## How it works

- **Range.** 3 months, 6 months, 1 year (the default) or 2 years, ending with the month in progress, or a custom range of any two dates.
- **Hierarchy.** A preset range resolves into months, quarters, half-years and years. By default groups follow the calendar (Q1 is January to March), and a group the range cuts short is marked partial. With *From range start* the months are grouped in threes, sixes and twelves from the start of the range, which is always balanced: 12 → 4 → 2 → 1.
- **Month in progress.** The current month covers the days so far and is marked as in progress, as is every period that contains it.
- **Custom range.** One summary for exactly those dates, on one card. The timeline becomes a window over the available history that can be dragged or resized. Where the host generates on demand, choosing the dates writes nothing: the range waits with one button that names the exact dates, shows the summary being written with a way to cancel, and offers *Regenerate* once it is there. Changing the dates while it is being written cancels the request.
- **Nothing to summarise.** A range in which no period has anything recorded shows one plain statement in place of the cards, with an action of the host's own. The toolbar stays in use, so another range is one click away.
- **First run.** A range with something to summarise and no summary yet shows the counts, the estimated wait and one button. A balanced year yields 12 monthly, 4 quarterly, 2 half-yearly and 1 yearly summary. Calendar alignment can add partial periods at either end, and the plan counts those periods too.
- **Generation.** The cards come on screen at once and each fills in as its summary arrives. Under them the rounds are listed in the order they are written, each with its count, beside the summaries written so far, with a progress line and *Cancel*. Cancelling, or a failure, keeps what arrived; a failure says how many were not written and *Try again* asks only for those. A first run ends at the most recent period; topping up a range leaves the reader where they were.
- **Partly generated.** A range with some summaries missing says how many and of which levels in a notice above the cards, and offers to generate the rest. A missing period says so on its card, on its dot and in the detail.
- **Cards.** One card per period at the level on screen. A card carries the period's title, sentiment, headline, summary, up to three counts, leading themes and a small curve of volume. Scroll inside the selected card’s summary text to read it in place, using a wheel, trackpad, touch drag, or the keyboard after focusing the text. The selected card has the accent border and a period still in progress is badged. Arrows at the edges page the row alongside drag and swipe.
- **Sentiment colour.** Green is positive, amber is mixed, red is negative, by the score (±0.15) or by a tone the host states. The pill, the distribution bar, its key, the theme chips and the curve on a card all take that one colour, and so does the ring in the detail. A colour never stands alone: its word and its figure are always beside it.
- **Full summary.** The panel beneath the cards shows the selected period's full text. The default measures include percentage changes from the previous period, volume over time, engagement, coverage, any counts and themes beyond those in the card, and links to the periods it was built from. The panel scrolls when it needs more room. Folding it away gives the cards more height.
- **Timeline.** One line with a dot and a label for every period of the level on screen; the selected dot is filled. The window over it marks the periods whose cards are showing: drag it to pan the cards, drag a handle to show more or fewer, click a dot to select that period.
- **Zoom.** Scroll, pinch on a trackpad, pinch with two fingers, or use the minus, slider and plus in the toolbar. Zooming out first fits more cards of the same level, then hands over to the next level up, whose cards arrive where the cards they are built from were; zooming in reverses it. The selected period stays on screen, so zooming out and back in returns to the same month.
- **Level mode.** *Auto* lets zoom choose the level and marks the one it has reached. Choosing a level pins it: zoom then only changes how many cards show.
- **Keyboard.** With focus on a card: Left and Right step through periods, Up and Down change level, Home and End jump to the ends, `+` and `-` zoom. The timeline's dots, its window and both handles are focusable and take the arrow keys.
- **Motion.** A change of level closes the finer cards into their parent, or opens the parent out into them. Under `prefers-reduced-motion` the level changes at once.
- **Theme.** Light by default, whatever the system prefers. Dark, and following the system, are choices in Options.

## Use the component

The sections below describe the component's props, what it asks your code for and what it expects back. The import and the stylesheet are in [Quick start](#quick-start). In this repository the component also lives in `src/` and the demo imports it from there.

See the [implementation guide](docs/IMPLEMENTATION-GUIDE.md) to generate and store summaries from your own records.

### Props

| Prop | Type | Notes |
| --- | --- | --- |
| `onRequestSummaries` | `SummaryLoader` | Required. Asked for the periods that still need a summary. Reads what exists; a period can be answered with an `availability` instead |
| `onGenerateSummaries` | `SummaryLoader` | Optional. Called only when the reader asks to generate. Without it nothing offers to |
| `estimateGeneration` | `(periods) => number \| [number, number]` | Seconds a generation of these periods takes, as one figure or a low and a high one. Defaults to 0.8 to 1.6 seconds a summary |
| `emptyAction` | `ReactNode \| ((context) => ReactNode)` | Shown where a range has nothing to summarise: a button, a link or a line of your own |
| `today` | `IsoDate` | Defaults to the device's local date |
| `minDate` | `IsoDate` | Earliest start of a custom range. Defaults to 24 months back |
| `defaultRange` | `RangeValue` | Defaults to `{ kind: 'preset', preset: '1y' }` |
| `onRangeChange` | `(range) => void` | Called when the reader changes the range |
| `onSelect` | `(period) => void` | Called when a period is selected |
| `defaultOptions` | `Partial<TimelineOptions>` | Opening level, alignment, density, measures, full summary open or folded, theme |
| `storageKey` | `string \| null` | Where the reader's options are kept in `localStorage`. `null` keeps nothing |
| `sources`, `sourceId`, `onSourceChange` | | Lets the reader switch between sources in Options |
| `optionsExtra` | `ReactNode` | Controls of your own at the end of Options. `Segmented` is exported for them |
| `panels` | `TimelinePanel[]` | The panels of the selected period's detail. Defaults to `defaultPanels` |
| `tokens` | `TimelineTokens` | Colours, including the three sentiment colours, and fonts |
| `labels`, `locale` | | Level and sentiment names, and number and date formatting |

### Data contract

#### The request

```ts
type SummaryLoader = (
  request: {
    range: RangeValue;
    periods: Period[];        // only the periods not yet loaded, each after the periods it is built from
    tree: PeriodTree;         // every period in the range and how they nest
    sourceId: string | undefined;
    signal: AbortSignal;      // aborted when the range or source changes
  },
  deliver: (summaries: PeriodSummary[]) => void,
) => Promise<PeriodSummary[] | void>;
```

Return every summary when the promise resolves, or call `deliver` as they become available, or both. Periods not yet delivered show as loading, so a service that builds quarters from months can send the months first. Reject to report a failure; the reader gets a message and a retry. Summaries are cached per source for as long as the component is mounted.

A period id is `level:start:end`, for example `quarter:2026-10-01:2026-12-06`. `end` is the last day with data, so the id of a period in progress changes each day and its summary is requested again.

```ts
interface PeriodSummary {
  id: string;
  headline?: string;
  summary?: string;          // blank lines separate paragraphs
  empty?: boolean;           // nothing recorded; `summary` is then shown as the reason
  metrics?: PeriodMetrics;   // stats, sentiment, trend, series, themes, figures, breakdowns
  extra?: Record<string, unknown>; // for your own panels
  availability?: 'available' | 'not-generated' | 'generating' | 'no-data' | 'failed'; // see below
}
```

Every part of `metrics` is optional and is left out cleanly when absent. A period returned with `empty: true`, or not returned at all once the request has finished, shows the empty state on its card, on its dot and in the detail.

What a card draws from `metrics`:

```ts
metrics: {
  sentiment: {
    score: 0.31,                       // -1 to 1; decides the card's colour
    tone: 'positive',                  // optional: state the tone instead of deriving it from the score
    distribution: [                    // optional: the bar, its key and the ring
      { label: 'Positive', share: 0.52 },
      { label: 'Mixed', share: 0.27 },
      { label: 'Negative', share: 0.21 },
    ],
  },
  stats: [{ label: 'Interactions', value: 173, change: 0.05, icon: 'notes' }], // the first three, with icons
  themes: [{ label: 'Dosing interval', share: 0.27, trend: 'flat' }],          // the first three, as chips
  trend: { points: [4, 6, 5, 9, 7] },  // the curve along the card's bottom edge; falls back to `series`
}
```

`icon` is one of `notes`, `people`, `places`, `messages`, `calendar`, `chart`, or any node of your own.

### Summaries that are generated on demand

A host whose summaries always exist needs none of this: return them from `onRequestSummaries` and stop reading here.

Where a summary may not have been written yet, `onRequestSummaries` says so for each period, and a second callback writes them when the reader asks. The reading request never generates.

| `availability` | Meaning | What the reader sees |
| --- | --- | --- |
| `available`, or left out with a `summary` | The summary is here | The summary |
| `not-generated` | There is something to summarise and no summary yet | *Not generated yet*, and the offer to generate |
| `generating` | You are already writing it and will `deliver` it on this request | *Generating…* until it arrives or the request ends |
| `no-data`, `empty: true`, or not returned | Nothing to summarise | *Nothing recorded* |
| `failed` | You tried and could not | *Could not be generated*, and the offer to try again |

The range as a whole follows from its periods: every period `no-data` is the empty state (with `emptyAction`); none available and some not generated is the guided start; some of each is the notice above the cards. A custom range is one period under the same rules, so it shows at once when you report it `available`.

```tsx
import { StrataTimeline, type SummaryLoader } from 'strata-timeline';

const body = (periods: { id: string; start: string; end: string; level: string }[]) =>
  JSON.stringify(periods.map(({ id, start, end, level }) => ({ id, start, end, level })));

// Reads what exists: [{ id, summary, metrics }, { id, availability: 'not-generated' }, { id, availability: 'no-data' }]
const loadSummaries: SummaryLoader = async ({ periods, signal }) => {
  const response = await fetch('/api/summaries/lookup', { method: 'POST', body: body(periods), signal });
  if (!response.ok) throw new Error('The summaries could not be loaded.');
  return response.json();
};

// Writes them: the service answers with one JSON line per summary, as each is finished.
const generateSummaries: SummaryLoader = async ({ periods, signal }, deliver) => {
  const response = await fetch('/api/summaries/generate', { method: 'POST', body: body(periods), signal });
  if (!response.ok || !response.body) throw new Error('The summaries could not be generated.');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop() ?? '';
    deliver(lines.filter(Boolean).map((line) => JSON.parse(line)));
  }
  if (rest.trim()) deliver([JSON.parse(rest)]);
};

export function Page() {
  return (
    <div style={{ height: '100dvh' }}>
      <StrataTimeline
        onRequestSummaries={loadSummaries}
        onGenerateSummaries={generateSummaries}
        estimateGeneration={(periods) => [periods.length * 0.8, periods.length * 1.6]}
        emptyAction={<a className="strata-button" href="/import">Import records</a>}
      />
    </div>
  );
}
```

`onGenerateSummaries` takes the same request as `onRequestSummaries` and is only ever called because the reader pressed a button:

- **`periods`** are the ones to write, each after the periods it is built from: the months, then the quarters, half-years and year. For a retry they are only the ones that did not arrive; for a custom range, or *Regenerate*, the one period.
- **Progress** is what you `deliver`. Each summary delivered fills in its card and counts toward its round, so a service that works level by level shows the rounds completing in order with nothing more to report. A period delivered as `no-data` counts as written and shows as nothing recorded.
- **`signal`** is aborted when the reader cancels, changes the range, the dates or the source, or the component unmounts. What was delivered before that is kept.
- **Reject** to report a failure. If the request ends before it delivers a result for each requested period, the reader sees how many were kept and can use *Try again* to request the rest.
- **`estimateGeneration`** only words the wait ("about 15 to 30 seconds"). It is asked again as summaries arrive, for what remains.

### An authenticated, per-user source

The component never sees credentials. The loader is your code, so it sends whatever your API needs and the server decides what that user may read.

```tsx
function useSummaryLoader(): SummaryLoader {
  const { getAccessToken, signIn } = useAuth(); // your own auth, not part of this repository

  return useCallback<SummaryLoader>(
    async ({ periods, sourceId, signal }, deliver) => {
      const response = await fetch(`/api/sources/${sourceId}/summaries:stream`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await getAccessToken()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ periods: periods.map(({ id, start, end, level }) => ({ id, start, end, level })) }),
        signal,
      });
      if (response.status === 401) {
        signIn();
        throw new Error('Your session has ended. Sign in to continue.');
      }
      if (!response.ok) throw new Error('The summaries could not be loaded.');

      // One JSON object per line, as each summary is generated.
      const lines = response.body!.pipeThrough(new TextDecoderStream()).getReader();
      let rest = '';
      for (;;) {
        const { value, done } = await lines.read();
        if (done) break;
        const parts = (rest + value).split('\n');
        rest = parts.pop()!;
        deliver(parts.filter(Boolean).map((line) => JSON.parse(line)));
      }
    },
    [getAccessToken, signIn],
  );
}
```

Things to keep on the server: who the user is and which territories, institutions or people they may see; the generation itself; and a cache keyed by user, source and period id. Keep the loader's identity stable (`useCallback`): a new function cancels the request in flight and asks again for whatever is still missing.

### Your own panels

The detail of the selected period is a list of panels. The built-in ones are ordinary values, so you can reorder them, leave some out or add your own.

```tsx
import { StrataTimeline, defaultPanels, sentimentPanel, themesPanel, type TimelinePanel } from 'strata-timeline';

const citations: TimelinePanel = {
  id: 'citations',
  title: 'Sources',
  placement: 'below', // under the text; the default, 'aside', sits beside it
  when: ({ summary }) => Array.isArray(summary.extra?.citations),
  render: ({ summary }) => <CitationList items={summary.extra!.citations as Citation[]} />,
};

<StrataTimeline panels={[sentimentPanel, themesPanel, citations]} ... />     // a chosen few
<StrataTimeline panels={[...defaultPanels, citations]} ... />                // everything, plus yours
```

A panel receives the period, its summary, the whole tree, the labels, the locale and `selectPeriod`. The `defaultPanels` list includes percentage changes, additional counts and themes, volume, figures and breakdowns. Hosts can also opt into `statsPanel`, `sentimentPanel` or `themesPanel` for a complete count list, a sentiment ring or all theme shares. The `seriesPanel`, `figuresPanel` and `breakdownsPanel` exports are also available individually.

### Your own palette

Every colour reads a `--strata-*` custom property first. Set them with the `tokens` prop or in CSS; use `light-dark()` for values that differ between the two schemes.

```tsx
<StrataTimeline
  tokens={{
    accent: 'light-dark(oklch(0.56 0.17 258), oklch(0.72 0.13 255))',
    accentInk: 'light-dark(oklch(0.46 0.16 258), oklch(0.82 0.09 250))',
    onAccent: 'light-dark(oklch(0.99 0.005 250), oklch(0.17 0.03 255))',
    accentWash: 'light-dark(oklch(0.945 0.03 255), oklch(0.3 0.05 258))',
    accentLine: 'light-dark(oklch(0.78 0.08 255), oklch(0.48 0.09 258))',
  }}
/>
```

| Token | CSS property | Used for |
| --- | --- | --- |
| `paper`, `paper2`, `surface` | `--strata-paper`, `--strata-paper-2`, `--strata-surface` | Main ground, wells, cards and panels |
| `line`, `lineStrong` | `--strata-line`, `--strata-line-strong` | Hairlines; control boundaries (keep 3:1) |
| `ink`, `ink2`, `ink3` | `--strata-ink`, `--strata-ink-2`, `--strata-ink-3` | Text, from primary to quietest (keep 4.5:1) |
| `accent`, `onAccent` | `--strata-accent`, `--strata-on-accent` | The selected period and the text on it (keep 4.5:1) |
| `accentInk` | `--strata-accent-ink` | Accent as text and as the edge of accent shapes (keep 4.5:1) |
| `accentWash`, `accentLine` | `--strata-accent-wash`, `--strata-accent-line` | The selected card's tint, the timeline window, quiet accent edges |
| `positive`, `mixed`, `negative` | `--strata-positive`, `--strata-mixed`, `--strata-negative` | The three sentiment colours. Their text and tint shades are derived from these |
| `font`, `fontDisplay` | `--strata-font`, `--strata-font-display` | Text and controls; period titles, headlines and large figures |

`?palette=cobalt` in the demo shows a palette set this way. It changes the accent and leaves the sentiment colours alone: keep the accent away from green, amber and red so the two are never confused.

## Agent skill

The repository includes a skill that guides a coding agent through the integration: installing the package, rendering the component, writing the summary loader, and building the pipeline that produces and stores the summaries (it points into the [implementation guide](docs/IMPLEMENTATION-GUIDE.md) rather than repeating it). It is a standard `SKILL.md` folder, `skills/strata-timeline/`, and the npm package ships it too.

Copy the folder to where your agent looks for skills.

**Claude Code**

```sh
# Personal skill, available in every project
mkdir -p ~/.claude/skills
cp -R node_modules/strata-timeline/skills/strata-timeline ~/.claude/skills/

# Or for this project only, committed with it
mkdir -p .claude/skills
cp -R node_modules/strata-timeline/skills/strata-timeline .claude/skills/
```

Then ask for it by name (`/strata-timeline`), or describe the task and Claude picks it up.

**Codex**

```sh
# For this repository
mkdir -p .agents/skills
cp -R node_modules/strata-timeline/skills/strata-timeline .agents/skills/

# Or for every repository
mkdir -p ~/.agents/skills
cp -R node_modules/strata-timeline/skills/strata-timeline ~/.agents/skills/
```

Then mention `$strata-timeline` in a prompt, or describe the task. Other runtimes that read `SKILL.md` folders take the same folder in their own skills directory. Without the package installed, copy `skills/strata-timeline` from this repository instead.

## Project layout

```
src/
  StrataTimeline.tsx      the component: one reducer for range, row view, place in time and level mode
  strata-timeline.css     all styling, both themes, tokens
  panels.tsx              the built-in panels of the detail
  hooks.ts                element width, reduced motion, stored options, summary loading and generation
  types.ts                the public types
  components/             card row, period card, timeline, detail panel, range states and generation progress,
                          toolbar controls, custom-range brush
  lib/                    dates, period hierarchy, zoom stops and row geometry, sentiment, formatting,
                          availability and generation state (unit-tested)
demo/                     the demo page and its fictional data
e2e/                      browser tests
```

State is local React state: one small reducer in the component, the reader's options in `localStorage`, and a summary cache in a hook. There is no state library, backend or sign-in.

## Library choices

All open source and free.

- **Radix Popover** (`@radix-ui/react-popover`, MIT) for the two popovers: focus handling, dismissal and collision-aware placement, with no styles of its own.
- **Archivo** (`@fontsource-variable/archivo`, OFL) for text and controls and **Source Serif 4** (`@fontsource-variable/source-serif-4`, OFL) for period titles, headlines and large figures, both self-hosted.
- Everything else is native: radio inputs for the segmented controls, a range input for the zoom slider, `<input type="date">` for the custom range, authored SVG for icons, the sparkline and the ring, CSS for layout, themes and motion.

Astryx was evaluated for the controls and not used. It is a full design system that expects to own the page's tokens and theme, adds a StyleX build step and tens of megabytes of dependencies, and is pre-1.0; this component has to drop into a host with its own look and needs only a popover, so a single unstyled primitive fits better.
