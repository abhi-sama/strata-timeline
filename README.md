# Strata Timeline

A full-screen React component for reading summaries over time. Months roll up into quarters, half-years and years. Each period is a card; the cards of one level sit side by side, and the colour of a card's sentiment runs through everything on it. Zoom out to fit more cards, and further to step up a level. A line along the bottom shows the whole range and which part of it the cards are showing.

The component knows nothing about any subject. It takes typed data and callbacks, and the host decides what a summary says. The demo fills it with invented field-medical insights.

![Months as cards, the selected month in full underneath, and the timeline](docs/screenshots/laptop-light.png)

| | |
| --- | --- |
| ![The full summary folded away, cards at full height](docs/screenshots/cards-tall.png) | ![Quarters, after zooming out](docs/screenshots/level-quarter.png) |
| ![Tablet, portrait](docs/screenshots/ipad-portrait-light.png) | ![Dark theme](docs/screenshots/laptop-dark.png) |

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
| `npm test` | Unit tests (Vitest): dates, hierarchy, zoom, sentiment, demo data |
| `npm run test:e2e` | Browser tests (Playwright) against the built demo. First run: `npx playwright install chromium` |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint |
| `npm run build` | Type-checks and builds the demo into `dist/` |

### Demo URL parameters

| Parameter | Effect |
| --- | --- |
| `dataset=institution` | Open the second sample source (also switchable in Options) |
| `today=2026-12-06` | Pin the current date |
| `speed=0` | Answer without the simulated delay (`speed=3` is three times slower) |
| `fail=1` | Fail the first request, to see the error state |
| `theme=dark` | Start in a theme: `system`, `light` or `dark` |
| `palette=cobalt` | Swap the palette through tokens |
| `store=0` | Do not remember options between visits |

All demo data is fictional. The compound, the study, the institutions, the territories and the people do not exist.

## How it works

- **Range.** 3 months, 6 months, 1 year (the default) or 2 years, ending with the month in progress, or a custom range of any two dates.
- **Hierarchy.** A preset range resolves into months, quarters, half-years and years. By default groups follow the calendar (Q1 is January to March), and a group the range cuts short is marked partial. With *From range start* the months are grouped in threes, sixes and twelves from the start of the range, which is always balanced: 12 → 4 → 2 → 1.
- **Month in progress.** The current month covers the days so far and is marked as in progress, as is every period that contains it.
- **Custom range.** One summary for exactly those dates, on one card. The timeline becomes a window over the available history that can be dragged or resized.
- **Cards.** One card per period at the level on screen. A card carries the period's title, sentiment, headline, summary, up to three counts, leading themes and a small curve of volume. When a preview runs long, **Read full summary** lets the reader scroll through the text in place. **Show less** returns to the preview. Turn on **Full summaries in cards** in Options to start cards expanded. The selected card has the accent border and a period still in progress is badged. Arrows at the edges page the row alongside drag and swipe.
- **Sentiment colour.** Green is positive, amber is mixed, red is negative, by the score (±0.15) or by a tone the host states. The pill, the distribution bar, its key, the theme chips and the curve on a card all take that one colour, and so does the ring in the detail. A colour never stands alone: its word and its figure are always beside it.
- **Full summary.** The panel beneath the cards shows the selected period's full text. The default measures include percentage changes from the previous period, volume over time, engagement, coverage, any counts and themes beyond those in the card, and links to the periods it was built from. The panel scrolls when it needs more room. Folding it away gives the cards more height.
- **Timeline.** One line with a dot and a label for every period of the level on screen; the selected dot is filled. The window over it marks the periods whose cards are showing: drag it to pan the cards, drag a handle to show more or fewer, click a dot to select that period.
- **Zoom.** Scroll, pinch on a trackpad, pinch with two fingers, or use the minus, slider and plus in the toolbar. Zooming out first fits more cards of the same level, then hands over to the next level up, whose cards arrive where the cards they are built from were; zooming in reverses it. The selected period stays on screen, so zooming out and back in returns to the same month.
- **Level mode.** *Auto* lets zoom choose the level and marks the one it has reached. Choosing a level pins it: zoom then only changes how many cards show.
- **Keyboard.** With focus on a card: Left and Right step through periods, Up and Down change level, Home and End jump to the ends, `+` and `-` zoom. The timeline's dots, its window and both handles are focusable and take the arrow keys.
- **Motion.** A change of level closes the finer cards into their parent, or opens the parent out into them. Under `prefers-reduced-motion` the level changes at once.
- **Theme.** Light by default, whatever the system prefers. Dark, and following the system, are choices in Options.

## Use the component

The component lives in `src/` and is imported from `src/index.ts`. It needs `react` 19 and `@radix-ui/react-popover`, and it brings its own stylesheet and font.

```tsx
import { StrataTimeline, type SummaryLoader } from './src';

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

The component fills its parent, so give the parent a height.
See the [implementation guide](docs/IMPLEMENTATION-GUIDE.md) to generate and store summaries from your own records.

### Props

| Prop | Type | Notes |
| --- | --- | --- |
| `onRequestSummaries` | `SummaryLoader` | Required. Asked for the periods that still need a summary |
| `today` | `IsoDate` | Defaults to the device's local date |
| `minDate` | `IsoDate` | Earliest start of a custom range. Defaults to 24 months back |
| `defaultRange` | `RangeValue` | Defaults to `{ kind: 'preset', preset: '1y' }` |
| `onRangeChange` | `(range) => void` | Called when the reader changes the range |
| `onSelect` | `(period) => void` | Called when a period is selected |
| `defaultOptions` | `Partial<TimelineOptions>` | Opening level, alignment, density, measures, full summary open or folded, theme |
| `storageKey` | `string \| null` | Where the reader's options are kept in `localStorage`. `null` keeps nothing |
| `sources`, `sourceId`, `onSourceChange` | | Lets the reader switch between sources in Options |
| `panels` | `TimelinePanel[]` | The panels of the selected period's detail. Defaults to `defaultPanels` |
| `tokens` | `TimelineTokens` | Colours, including the three sentiment colours, and fonts |
| `labels`, `locale` | | Level and sentiment names, and number and date formatting |

### The request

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
import { StrataTimeline, defaultPanels, sentimentPanel, themesPanel, type TimelinePanel } from './src';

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

## Project layout

```
src/
  StrataTimeline.tsx      the component: one reducer for range, row view, place in time and level mode
  strata-timeline.css     all styling, both themes, tokens
  panels.tsx              the built-in panels of the detail
  hooks.ts                element width, reduced motion, stored options, summary loading
  types.ts                the public types
  components/             card row, period card, timeline, detail panel, toolbar controls, custom-range brush
  lib/                    dates, period hierarchy, zoom stops and row geometry, sentiment, formatting (unit-tested)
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
