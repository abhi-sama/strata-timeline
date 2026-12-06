---
name: Strata Timeline
description: A full-screen timeline for reading period summaries, drawn as a surveyor's graduated staff.
colors:
  paper: "oklch(0.995 0.002 85)"
  paper-dark: "oklch(0.19 0.008 62)"
  paper-2: "oklch(0.965 0.006 80)"
  paper-2-dark: "oklch(0.155 0.008 62)"
  surface: "oklch(1 0 0)"
  surface-dark: "oklch(0.245 0.009 62)"
  line: "oklch(0.895 0.008 80)"
  line-dark: "oklch(0.33 0.01 62)"
  line-strong: "oklch(0.6 0.012 70)"
  line-strong-dark: "oklch(0.58 0.012 70)"
  ink: "oklch(0.21 0.014 60)"
  ink-dark: "oklch(0.955 0.006 85)"
  ink-2: "oklch(0.4 0.012 60)"
  ink-2-dark: "oklch(0.8 0.008 80)"
  ink-3: "oklch(0.5 0.01 60)"
  ink-3-dark: "oklch(0.68 0.008 80)"
  accent: "oklch(0.72 0.18 50)"
  accent-dark: "oklch(0.75 0.165 54)"
  accent-ink: "oklch(0.5 0.15 42)"
  accent-ink-dark: "oklch(0.82 0.13 60)"
  on-accent: "oklch(0.2 0.03 50)"
  accent-wash: "oklch(0.95 0.045 68)"
  accent-wash-dark: "oklch(0.31 0.055 56)"
  accent-line: "oklch(0.8 0.11 60)"
  accent-line-dark: "oklch(0.5 0.1 54)"
  danger: "oklch(0.5 0.17 28)"
  danger-dark: "oklch(0.78 0.12 30)"
typography:
  headline: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "clamp(1.625rem, 1.05rem + 1.7cqi, 2.5rem)", fontWeight: 640, lineHeight: 1.1, letterSpacing: "-0.02em", fontVariation: "'wdth' 96" }
  body: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "1.0625rem", fontWeight: 400, lineHeight: 1.62 }
  figure: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "1.5rem", fontWeight: 620, letterSpacing: "-0.01em", fontFeature: "'tnum'" }
  control: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.875rem", fontWeight: 540, lineHeight: 1.45 }
  label: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.8125rem", fontWeight: 600, lineHeight: 1.45 }
  rail-label: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.875rem", fontWeight: 660, lineHeight: 1, fontVariation: "'wdth' 80", fontFeature: "'tnum'" }
  graduation: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.6875rem", fontWeight: 480, fontVariation: "'wdth' 80" }
rounded:
  mark: "3px"
  rail: "5px"
  brush: "6px"
  segment: "7px"
  control: "9px"
  track: "10px"
  popover: "14px"
  pill: "999px"
spacing:
  target: "36px"
  row-min: "22px"
  row-max: "58px"
  row-gap: "3px"
  stage-pad: "clamp(20px, 3.4cqi, 48px)"
components:
  button: { backgroundColor: "{colors.paper}", textColor: "{colors.ink}", typography: "{typography.control}", rounded: "{rounded.control}", padding: "0 12px", height: "{spacing.target}" }
  button-hover: { backgroundColor: "{colors.paper-2}" }
  button-primary: { backgroundColor: "{colors.ink}", textColor: "{colors.paper}", rounded: "{rounded.control}" }
  button-quiet: { backgroundColor: "{colors.paper}", textColor: "{colors.ink-2}" }
  icon-button: { textColor: "{colors.ink-2}", rounded: "{rounded.control}", size: "{spacing.target}" }
  segmented: { backgroundColor: "{colors.paper-2}", rounded: "{rounded.track}", padding: "3px" }
  segment-checked: { backgroundColor: "{colors.ink}", textColor: "{colors.paper}", rounded: "{rounded.segment}" }
  chip: { backgroundColor: "{colors.accent-wash}", textColor: "{colors.accent-ink}", rounded: "{rounded.pill}", padding: "2px 9px" }
  chip-quiet: { backgroundColor: "{colors.paper-2}", textColor: "{colors.ink-2}" }
  rail-block: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", typography: "{typography.rail-label}" }
  rail-block-lineage: { backgroundColor: "{colors.accent-wash}", textColor: "{colors.ink}" }
  rail-block-selected: { backgroundColor: "{colors.accent}", textColor: "{colors.on-accent}" }
  today-flag: { backgroundColor: "{colors.accent-ink}", textColor: "{colors.paper}", typography: "{typography.graduation}" }
  popover: { backgroundColor: "{colors.surface}", rounded: "{rounded.popover}", padding: "16px" }
---

# Design System: Strata Timeline

## Overview

**Creative North Star: "The Surveyor's Staff"**

Strata Timeline is drawn like a graduated measuring staff laid along the bottom of a sheet of white paper. The ground is paper, the text is warm ink, divisions are hairlines, and one survey orange is kept for the reading: the period in hand, the periods it belongs to, and today. Every level of the hierarchy (month, quarter, half-year, year) is on the rail at once; the active level is a tall band and the others shrink toward tick marks behind it.

The surface is an operating tool, not a page. There is no header, navigation or footer. The summary owns the top of the screen, one control strip sits directly above the rail, and the rail is a fixed band at the bottom. Controls are ink, never orange, so the accent always means "this is what you are reading". Both themes come from the same tokens through `light-dark()`; the dark theme is warm near-black paper with the same roles, not an inverted palette.

Every colour and the typeface read a host property first (`--strata-paper`, `--strata-ink`, `--strata-accent` and so on, plus `--strata-font`), so a host can re-ink the component without editing the stylesheet. The internal names (`--paper`, `--ink`, `--accent`) are what component styles use.

**Key Characteristics:**
- White paper, warm ink, hairline divisions; no cards and no top chrome.
- One accent, reserved for selection, lineage, today and the single lead datum of a measure.
- One typeface, Archivo Variable: condensed for graduations, regular for reading.
- A fixed-height rail of four stacked rows; the active row is tall, the rest recede.
- Sized for touch: a 36px target that becomes 44px on coarse pointers.

## Colors

A near-neutral warm paper-and-ink scale with a single orange. Values are in the frontmatter in OKLCH, the stylesheet's own format; each `-dark` key is the second argument of the same `light-dark()` token.

### Primary
- **Survey Orange** (`--accent`): the fill of the selected period on the rail, the peak column of a chart, the sentiment mark, the top sentiment band, the custom-range window, and the dashed outline of an empty selection.
- **Burnt Orange Ink** (`--accent-ink`): orange as text and as the edge of orange shapes. The 1.5px edge of the selected block, the today line and its flag, the lead theme bar, an upward trend arrow, the underline on the level Auto has reached, and chip text.
- **Ink on Orange** (`--on-accent`): the only text colour on a Survey Orange fill. It is the same dark ink in both themes.
- **Lineage Wash** and **Lineage Edge** (`--accent-wash`, `--accent-line`): the fill and 1px edge of the selected period's ancestors, and the fill of the in-progress chip.

### Neutral
- **Staff Paper** (`--paper`): the main ground, the control strip, button and field fills.
- **Rail Ground** (`--paper-2`): the band behind the rail, the segmented track, hover fills, quiet chips.
- **Sheet** (`--surface`): rail blocks at full weight, the brush track, popovers. Pure white in light; one step lighter than the paper in dark.
- **Hairline** (`--line`): 1px dividers, minor graduations, skeleton bars, unfilled bar track.
- **Major Graduation** (`--line-strong`): the start of a new parent period on the rail, button and field borders, resting chart bars, breadcrumb separators. Holds 3:1 against the paper.
- **Warm Ink**, **Second Ink**, **Faint Ink** (`--ink`, `--ink-2`, `--ink-3`): primary text; supporting text and labels; axis labels and the quietest text.
- **Field Red** (`--danger`): the border and message of an invalid date field. Nothing else.

### Named Rules
**The Reading Rule.** Orange marks what is being read and nothing else: the selected period, its lineage, today, and at most one lead datum per measure. A control is never orange.

**The Ink Controls Rule.** Checked, active and primary states are a `--ink` fill with `--paper` text. Focus is a 2px `--ink` outline offset 2px (inset 2px on rail blocks). Native form controls take `accent-color: var(--ink)`.

**The Dark Ink On Orange Rule.** Text on a `--accent` fill is `--on-accent`, never white. As built, the one paper-coloured label on an orange tone is the today flag, which sits on the deeper `--accent-ink`.

**The Edge Carries State Rule.** The orange fill alone is under 3:1 against white, so the selected block also carries a 1.5px `--accent-ink` inset edge and weight 700. Never signal selection by fill alone.

## Typography

**Display Font:** Archivo Variable (with ui-sans-serif, system-ui, sans-serif)
**Body Font:** Archivo Variable, same family
**Label/Mono Font:** none; figures use tabular numerals from the same face

**Character:** One grotesque across its width axis. Reading text is set at normal width and generous leading; anything that behaves like a graduation on a scale is condensed to 80% (`--grad-stretch`) so labels fit narrow divisions.

### Hierarchy
- **Headline** (640, `clamp(1.625rem, 1.05rem + 1.7cqi, 2.5rem)`, 1.1, -0.02em, width 96%): the summary's headline, capped at 22em and balanced. Empty and failed states step down to 1.875rem and 1.625rem maxima.
- **Body** (400, `--read-size` 1.0625rem, `--read-leading` 1.62): the summary text, capped at 66ch. Compact density uses 0.9375rem and 1.52.
- **Figure** (620, 1.5rem for the lead figures, 1.0625rem otherwise, tabular): measured values.
- **Control** (540, 0.875rem): buttons, segments, switches. Breadcrumbs and list rows use 0.9375rem.
- **Label** (600, 0.8125rem, `--ink-2`, sentence case): panel titles, field labels, definition terms.
- **Rail label** (540 to 660 and 0.75rem to 0.875rem, interpolated by the row's weight, width 80%, tabular): period names on the rail; 700 when selected.
- **Graduation** (480, 0.6875rem, width 80%, `--ink-3`): axis labels, brush ticks, the today flag (660).

### Named Rules
**The One Face Rule.** Archivo Variable is the only typeface. Hierarchy comes from weight, size and width, never from a second family, uppercase or letter-spaced labels.

**The Condensed Graduation Rule.** `--grad-stretch` applies to scale labels only: rail blocks, chart axes, brush ticks, the today flag. Sentences are never condensed; the note inside a wide rail block returns to 100%.

**The Tabular Figures Rule.** Any number that can change in place (figures, dates, shares, range buttons) uses `font-variant-numeric: tabular-nums`.

Weights are tuned per role on the variable axis and a few sit within 20 units of each other (600 and 620; 640, 650 and 660). Use the role weights above for new work.

## Layout

The component is a three-row grid that fills its container: a scrolling stage (`minmax(0, 1fr)`), the control strip, and the rail. It is its own inline-size container named `strata`, and every breakpoint is a container query, so it responds to the space it is given, not to the window.

- **Stage.** Block padding `--stage-pad`; inline padding `clamp(20px, 5cqi, 80px)`; content capped at 1200px. The stage scrolls on its own and shows a soft edge shadow at whichever edge has more to scroll to.
- **Summary.** Trail on top (step arrows, breadcrumb, period dates and status chip pushed to the end). Below it, one column under 960px; text plus a 280 to 344px measures column from 960px; a 1.12fr / 1fr split with measures in two columns from 1180px. Between 640 and 960px the measures sit under the text in two columns.
- **Control strip.** Range on the left, level centred, zoom and options on the right, 7px block padding. Under 900px the level labels shorten; under 700px zoom buttons and the custom-range text are hidden.
- **Rail.** `--rail-height` is `18px + 4 × --row-min + (--row-max − --row-min) + 3 × --row-gap`, the same whatever the range. A row's height is `--row-min` plus its weight times the difference.
- **Targets and density.** `--target` is 36px; on coarse pointers it is 44px with rows of 30px to 60px. Compact density lowers `--row-max` to 46px and tightens the reading size and stage padding.
- **Rhythm.** Measures are separated by 18px padding and a hairline; column gaps are `clamp(24px, 3cqi, 40px)`; control gaps are 8px. Safe-area insets are honoured on all four sides.

### Named Rules
**The Fixed Rail Rule.** Nothing below the summary changes height when the range, level or data changes. New controls go in the strip or a popover, never in a new band.

**The Own-Width Rule.** Size with `cqi` and `@container strata`, not viewport units or media queries. Media queries are for input and preference only (pointer, hover, reduced motion, forced colours).

## Elevation & Depth

The system is flat. Structure comes from hairlines and from the tonal step between paper, rail ground and sheet. The only cast shadows are under a popover and at a scrolled edge of the stage. Depth is used once, in the rail, as a real 3D space: rows recede with their distance from the active level.

### Shadow Vocabulary
- **Popover** (`box-shadow: 0 14px 36px -10px var(--shadow), 0 2px 6px -2px var(--shadow)`): date-range and options popovers only.
- **Scroll edge** (`radial-gradient(farthest-side at 50% 0, var(--edge-shade), transparent)`, 14px): top and bottom of the stage, shown only where there is more to scroll to.
- **Inset hairlines** (`inset 0 0 0 1px var(--line)`): the drawn edge of tracks, quiet chips and rail blocks. These are lines, not elevation.

### Rail depth
With depth on and motion allowed, the rail viewport has `perspective: 760px` with its origin at the selected period (`--vanish-x`, 70%). Each row moves straight back by 40px and loses 8% opacity per level of distance. Rows also lose height, fill (sheet mixed toward rail ground) and ink (ink mixed toward faint ink) by weight. In Auto the rows follow the zoom frame by frame; a pinned level eases over 280ms with `--ease-out`.

### Named Rules
**The Front Row Is Flat Rule.** The active row carries no transform, so its text sits on the pixel grid. Rows go straight back and are never tilted, because a tilted row shears its text. Depth is transform and opacity only, and is off under reduced motion.

**The Never Cut Dead Rule.** Where content continues past an edge it is never cut dead. The stage keeps its text fully legible and shows a soft 14px shadow at whichever edge has more to scroll to; the rail fades through a 32px mask at whichever end runs on.

## Shapes

Small, quiet corners that grow with the size of the object: 2 to 3px on marks (bars, swatches, skeleton lines, label patches), 5px on the outer ends of a rail row, 6px on the brush, 9px on buttons, 10px on the segmented track with 7px segments inside its 3px padding, 14px on popovers. Full rounding is kept for chips and the switch. Rail blocks inside a row are square: a row is one band divided by lines, a hairline where a period starts and a strong line where its parent starts.

Borders are 1px; the selected edge is 1.5px; the today line is 1.5px; the brush window has 2px top and bottom rules and two 6px ink handles. Chart bars are square at the base and rounded 3px on top. Icons are drawn in one 16px grid with a 1.6px round stroke in `currentColor`. Radii are literals in the stylesheet, not custom properties; date fields use 8px where buttons use 9px.

## Components

### Buttons
- **Shape:** 9px corners, `--target` tall, 12px inline padding, 1px `--line-strong` border on `--paper`.
- **Primary and active:** `--ink` fill and border with `--paper` text; hover mixes 14% paper into the ink.
- **Quiet:** `--line` border and `--ink-2` text, used for quick-range shortcuts in the date popover.
- **Icon button:** a borderless `--target` square in `--ink-2`; hover is an 8% ink tint; open is an ink fill.
- **States:** hover to `--paper-2` over 120ms, on fine pointers only; press scales to 0.97; disabled is 35 to 45% opacity.

### Segmented control
A `--paper-2` track with an inset hairline and 3px padding. The checked segment is ink on paper. In Auto, the level the zoom has reached is marked by a 2px `--accent-ink` underline and ink text, not a fill. Used for range, level and the choices in the options popover.

### Chips
Pill, 0.8125rem at weight 560. The status chip is `--accent-wash` with `--accent-ink` text; the quiet variant is `--paper-2` with an inset hairline. Chips state a fact about the period; they are not buttons.

### Rail block
A period on the rail. Resting: sheet fill, hairline edges, a 3px volume bar along the bottom scaled to the period's share of the busiest. Lineage: wash fill, 1px `--accent-line` edge. Selected: orange fill, `--on-accent` text, 1.5px `--accent-ink` edge. The unfinished part of a period is hatched at 135 degrees in 20% of the text colour. Loading shows a moving sheen; an empty period is hollow with a dashed outline. Labels sit on a patch of the block's own fill so the today line never strikes through them. Blocks under 30px drop the label; under 72px they drop the year.

### Today marker
A 1.5px `--accent-ink` line through all rows with a small condensed flag above it.

### Range brush
Shown for a custom range in place of the rows: a sheet track with month ticks, an orange window at 26% with 2px rules, ink handles with a widened touch area, and a readout of dates and day count above.

### Summary and measures
Headline, body, then a hairline and "built from" rows that link to the child periods. Measures are plain sections divided by hairlines: lead figures, a sentiment scale with one orange mark, a banded distribution, a column chart whose peak alone is orange and labelled, and 3px share bars whose first bar is `--accent-ink`. Swapping periods fades the body in over 160ms; loading shows breathing skeleton lines at the reading size.

### Popovers and fields
A 14px-cornered sheet with a hairline border, 16px padding and the popover shadow, opening upward from the strip with a 180ms scale from 0.96. Fields are at least 40px tall on paper with a `--line-strong` border. Source options are bordered 10px rows that take an ink border when chosen. Switches are 40 × 24px pills, ink when on.

## Do's and Don'ts

### Do:
- **Do** set colours through the tokens and give both schemes with `light-dark()`; expose anything a host may need as `--strata-*` with the internal token as its reader.
- **Do** keep orange for the reading: the selected period, its lineage, today, and one lead datum per measure.
- **Do** pair every orange fill with an `--accent-ink` edge or rule so state does not rest on a sub-3:1 fill.
- **Do** make checked, active and primary controls ink on paper, with a 2px ink focus outline.
- **Do** size interactive things from `--target`, and rail rows from `--row-min` and `--row-max`.
- **Do** condense scale labels with `--grad-stretch` and use tabular numerals for figures.
- **Do** divide content with 1px hairlines and space; keep the stage, strip and rail as the only three bands.
- **Do** gate hover styles behind `(hover: hover) and (pointer: fine)` and decorative motion behind `prefers-reduced-motion: no-preference`.

### Don't:
- **Don't** put white or paper-coloured text on `--accent`; use `--on-accent`.
- **Don't** use orange for buttons, switches, focus rings or links.
- **Don't** add a second accent or a second typeface; the brief rules out green.
- **Don't** wrap measures in cards, add drop shadows outside popovers and the stage's scroll edges, or add a header, toolbar or footer.
- **Don't** tilt or transform the active rail row, and don't animate layout properties in the rail.
- **Don't** let the rail or control strip change height with the data.
- **Don't** use viewport units or width media queries for layout; the component may not be full-window in a host.
- **Don't** set sentences in the condensed width or label sections in uppercase.
