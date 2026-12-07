---
name: Strata Timeline
description: A full-screen timeline of period summaries, drawn as a row of cards on a reading desk over a line of dots.
colors:
  paper: "oklch(0.982 0.008 78)"
  paper-dark: "oklch(0.19 0.008 62)"
  paper-2: "oklch(0.955 0.012 76)"
  paper-2-dark: "oklch(0.27 0.01 62)"
  surface: "oklch(0.998 0.003 85)"
  surface-dark: "oklch(0.235 0.009 62)"
  line: "oklch(0.905 0.012 76)"
  line-dark: "oklch(0.33 0.01 62)"
  line-strong: "oklch(0.62 0.014 70)"
  line-strong-dark: "oklch(0.58 0.012 70)"
  ink: "oklch(0.2 0.014 55)"
  ink-dark: "oklch(0.955 0.006 85)"
  ink-2: "oklch(0.4 0.014 58)"
  ink-2-dark: "oklch(0.8 0.008 80)"
  ink-3: "oklch(0.5 0.012 60)"
  ink-3-dark: "oklch(0.68 0.008 80)"
  accent: "oklch(0.58 0.172 40)"
  accent-dark: "oklch(0.74 0.16 52)"
  accent-ink: "oklch(0.5 0.155 40)"
  accent-ink-dark: "oklch(0.82 0.13 60)"
  on-accent: "oklch(0.995 0.005 80)"
  on-accent-dark: "oklch(0.2 0.03 50)"
  accent-wash: "oklch(0.968 0.024 62)"
  accent-wash-dark: "oklch(0.285 0.04 55)"
  accent-line: "oklch(0.83 0.095 55)"
  accent-line-dark: "oklch(0.5 0.1 54)"
  positive: "oklch(0.64 0.165 148)"
  positive-dark: "oklch(0.76 0.16 150)"
  positive-ink: "oklch(0.43 0.13 148)"
  positive-ink-dark: "oklch(0.87 0.096 150)"
  positive-wash: "oklch(0.955 0.035 148)"
  positive-wash-dark: "oklch(0.31 0.05 150)"
  mixed: "oklch(0.77 0.15 80)"
  mixed-dark: "oklch(0.83 0.135 85)"
  mixed-ink: "oklch(0.43 0.13 80)"
  mixed-ink-dark: "oklch(0.87 0.081 85)"
  mixed-wash: "oklch(0.955 0.035 80)"
  mixed-wash-dark: "oklch(0.31 0.05 85)"
  negative: "oklch(0.61 0.2 24)"
  negative-dark: "oklch(0.71 0.165 24)"
  negative-ink: "oklch(0.43 0.13 24)"
  negative-ink-dark: "oklch(0.87 0.099 24)"
  negative-wash: "oklch(0.955 0.035 24)"
  negative-wash-dark: "oklch(0.31 0.05 24)"
  danger: "oklch(0.5 0.17 28)"
  danger-dark: "oklch(0.78 0.12 30)"
typography:
  period-title: { fontFamily: "Source Serif 4 Variable, Iowan Old Style, Palatino Linotype, Georgia, serif", fontSize: "1.3125rem", fontWeight: 620, lineHeight: 1.25, letterSpacing: "-0.01em" }
  headline: { fontFamily: "Source Serif 4 Variable, Iowan Old Style, Palatino Linotype, Georgia, serif", fontSize: "1.375rem", fontWeight: 600, lineHeight: 1.25, letterSpacing: "-0.01em" }
  figure: { fontFamily: "Source Serif 4 Variable, Iowan Old Style, Palatino Linotype, Georgia, serif", fontSize: "1.625rem", fontWeight: 600, letterSpacing: "-0.01em", fontFeature: "'tnum'" }
  body: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "1rem", fontWeight: 400, lineHeight: 1.6 }
  card-headline: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.9375rem", fontWeight: 640, lineHeight: 1.3 }
  card-text: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.875rem", fontWeight: 400, lineHeight: 1.5 }
  control: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.875rem", fontWeight: 540, lineHeight: 1.45 }
  label: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.8125rem", fontWeight: 620, lineHeight: 1.45 }
  caption: { fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif", fontSize: "0.6875rem", fontWeight: 400, lineHeight: 1.35 }
rounded:
  swatch: "2px"
  mark: "4px"
  segment: "8px"
  field: "9px"
  control: "10px"
  track: "11px"
  window: "13px"
  card: "16px"
  pill: "999px"
spacing:
  target: "40px"
  target-coarse: "44px"
  arrow: "36px"
  arrow-target-coarse: "44px"
  card-pad: "16px"
  card-pad-compact: "13px"
  card-gap: "14px"
  card-slot-min: "244px"
  row-pad: "clamp(24px, 2.2cqi, 32px)"
  timeline-height: "64px"
  timeline-height-coarse: "72px"
components:
  toolbar: { backgroundColor: "{colors.surface}", rounded: "{rounded.card}", padding: "6px" }
  button: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", typography: "{typography.control}", rounded: "{rounded.control}", padding: "0 12px", height: "{spacing.target}" }
  button-hover: { backgroundColor: "{colors.paper-2}" }
  button-primary: { backgroundColor: "{colors.accent}", textColor: "{colors.on-accent}", rounded: "{rounded.control}" }
  button-quiet: { backgroundColor: "{colors.surface}", textColor: "{colors.ink-2}" }
  icon-button: { textColor: "{colors.ink-2}", rounded: "{rounded.control}", size: "{spacing.target}" }
  icon-button-open: { backgroundColor: "{colors.accent-wash}", textColor: "{colors.accent-ink}" }
  segmented: { backgroundColor: "{colors.paper-2}", rounded: "{rounded.track}", padding: "3px" }
  segment: { textColor: "{colors.ink-2}", typography: "{typography.control}", rounded: "{rounded.segment}", padding: "0 12px" }
  segment-checked: { backgroundColor: "{colors.accent}", textColor: "{colors.on-accent}", rounded: "{rounded.segment}" }
  segment-current: { backgroundColor: "{colors.surface}", textColor: "{colors.accent-ink}", rounded: "{rounded.segment}" }
  period-card: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", typography: "{typography.card-text}", rounded: "{rounded.card}", padding: "16px 16px 0" }
  tone-pill-positive: { backgroundColor: "{colors.positive-wash}", textColor: "{colors.positive-ink}", typography: "{typography.label}", rounded: "{rounded.pill}", padding: "3px 10px 3px 8px" }
  tone-pill-mixed: { backgroundColor: "{colors.mixed-wash}", textColor: "{colors.mixed-ink}", rounded: "{rounded.pill}" }
  tone-pill-negative: { backgroundColor: "{colors.negative-wash}", textColor: "{colors.negative-ink}", rounded: "{rounded.pill}" }
  badge: { backgroundColor: "{colors.accent-wash}", textColor: "{colors.accent-ink}", rounded: "{rounded.pill}", padding: "2px 8px" }
  badge-quiet: { backgroundColor: "{colors.paper-2}", textColor: "{colors.ink-2}" }
  detail-panel: { backgroundColor: "{colors.surface}", rounded: "{rounded.card}", padding: "18px 20px 24px" }
  popover: { backgroundColor: "{colors.surface}", rounded: "{rounded.card}", padding: "16px" }
  field: { backgroundColor: "{colors.surface}", textColor: "{colors.ink}", rounded: "{rounded.field}", padding: "0 10px", height: "{spacing.target}" }
  timeline-window: { rounded: "{rounded.window}" }
---

# Design System: Strata Timeline

## Overview

**Creative North Star: "The Reading Desk"**

Strata Timeline is laid out like a desk with papers on it. The ground is warm near-white paper; each period is a white card with a hairline edge and a soft shadow. The periods of one level (month, quarter, half-year, year) sit side by side in a row. Zooming out fits more cards and then swaps them for the level above, each parent arriving where its children were. The selected period is read in full in a panel under the row, and a single line of dots along the bottom shows the whole range with a window over the periods on screen.

Two kinds of colour carry meaning. One burnt orange marks what the reader has chosen: the selected card, the timeline window, checked controls and the confirming action. Three sentiment colours mean one thing each wherever they appear: green is positive, amber is mixed, red is negative. A sentiment colour is always accompanied by its word and its figure.

The surface is an operating tool with no header, navigation or footer. From top to bottom it has four parts: one toolbar, the card row, the detail panel, the timeline. Light is the default colour scheme whatever the system prefers (`color-scheme: light`); dark and system are options the reader chooses, and both schemes come from the same tokens through `light-dark()`. Every colour and both typefaces read a host property first (`--strata-paper`, `--strata-accent`, `--strata-positive`, `--strata-font`, `--strata-font-display` and so on), so a host can set a palette without editing the stylesheet.

**Key Characteristics:**
- Warm paper, white cards with a hairline and one soft shadow.
- One orange for the reader's choice; green, amber and red for sentiment, never without a word and a figure.
- A serif for period titles, headlines and large figures; a grotesque for text and controls.
- A card keeps every part and tightens each one as it loses height; the excerpt gives up lines first.
- Targets are 40px with a fine pointer and 44px with a coarse one.

## Colors

A warm neutral scale, one burnt orange, and three sentiment hues. Values are in the frontmatter in OKLCH, the stylesheet's own format; each `-dark` key is the second argument of the same `light-dark()` token.

### Primary
- **Burnt Orange** (`--accent`): the fill of checked segments, primary and active buttons, the switch when on and the selected dot; the border of the selected card, the timeline window, the custom-range window and their grips; the filled part of the zoom slider; the peak column of a chart and the filled part of a theme share bar. It is also the `accent-color` of native controls.
- **Burnt Orange Ink** (`--accent-ink`): orange as text. The label of the selected dot, badge text, the level Auto has reached, the open options button, and hover on breadcrumbs, row arrows and "built from" rows.
- **On Orange** (`--on-accent`): the text colour on a Burnt Orange fill. Near-white in light, dark ink in dark.
- **Orange Wash** (`--accent-wash`): the tint of the selected card (55% over the card white), the timeline window (70%), the in-progress badge, the open options button and a chosen source row.
- **Orange Line** (`--accent-line`): the 1px inset edge of the level Auto has reached, and the hover border of a row arrow.

### Secondary
- **Positive Green**, **Mixed Amber**, **Negative Red** (`--positive`, `--mixed`, `--negative`): the dot in a tone pill, the bands of the distribution bar and ring, key swatches, and the sparkline stroke and its fading fill. A distribution with more than three bands mixes neighbouring hues in OKLCH for the bands in between.
- **Sentiment inks** (`--positive-ink`, `--mixed-ink`, `--negative-ink`): text on a sentiment wash and the score beside the ring. Derived from the hue with relative colour syntax: `oklch(from <hue> 0.43 min(c, 0.13) h)` in light, `oklch(from <hue> 0.87 calc(c * 0.6) h)` in dark.
- **Sentiment washes** (`--positive-wash`, `--mixed-wash`, `--negative-wash`): the fill of tone pills and theme chips. `oklch(from <hue> 0.955 0.035 h)` in light, `oklch(from <hue> 0.31 0.05 h)` in dark.

The frontmatter lists the ink and wash values as they resolve from the default hues. Components do not name a sentiment directly: an element with `data-tone` sets `--tone`, `--tone-ink` and `--tone-wash`, and its children use those. With no sentiment the three fall back to `--line-strong`, `--ink-2` and `--paper-2`.

### Neutral
- **Desk Paper** (`--paper`): the ground of the component and the fill of a resting timeline dot.
- **Paper Shade** (`--paper-2`): the segmented track, button hover, quiet badges, neutral chips.
- **Card White** (`--surface`): toolbar, cards, detail panel, popovers, buttons, fields, row arrows, slider thumb, grips.
- **Hairline** (`--line`): 1px borders and dividers, the timeline line, skeleton bars, unfilled bar and ring tracks.
- **Strong Line** (`--line-strong`): field borders, hovered card and button borders, resting dot borders, the empty card's dashed border, resting chart columns, the switch when off.
- **Ink**, **Second Ink**, **Third Ink** (`--ink`, `--ink-2`, `--ink-3`): primary text and focus outlines; supporting text and labels; icons beside counts, separators, trend marks.
- **Field Red** (`--danger`): the border and message of an invalid date field. Nothing else.

### Named Rules
**The Word And Figure Rule.** A sentiment colour never appears without its word and its value. The tone pill is dot, name, score; every band of the bar or ring has a key entry with its name and share. Under forced colours the sentiment marks keep their own colours.

**The Chosen Rule.** Orange means the reader chose it or is about to: selection, the window, checked and primary controls. Its only use on data is to mark quantity in the detail measures (the peak column, the filled part of a theme bar), never sentiment.

**The Neutral Dots Rule.** Timeline dots are neutral or orange. They do not carry sentiment, so the orange accent and the amber of a mixed period never sit side by side as dots.

**The Three Hues Rule.** A host sets three sentiment colours; every ink and wash is derived from them. Do not hand-pick a sentiment ink or wash.

## Typography

**Display Font:** Source Serif 4 Variable (with Iowan Old Style, Palatino Linotype, Georgia, serif)
**Body Font:** Archivo Variable (with ui-sans-serif, system-ui, sans-serif)
**Label/Mono Font:** none; figures use tabular numerals from whichever face they are set in

**Character:** A text serif for what a period is called and what it says in one line, and a grotesque for everything read at length or operated. The serif is set tight (-0.01em) at weights 600 to 620; the grotesque runs from 400 to 680.

### Hierarchy
- **Period title** (serif, 620, 1.3125rem, 1.25, -0.01em): the title of a card. The detail panel's title uses the same style at 1.375rem.
- **Headline** (serif, 600, 1.375rem, 1.25, -0.01em, balanced): the headline of the full summary. A card 660px wide or more sets its headline in the serif at 1.25rem while the full summary is folded; popover titles are 1.125rem.
- **Figure** (serif, 600, 1.625rem, -0.01em, tabular): the large figures in the detail. The ring's centre is 1.25rem and the sentiment score 1.375rem in the same face. Secondary figures are Archivo 620 at 1.0625rem.
- **Body** (Archivo, 400, `--read-size` 1rem, `--read-leading` 1.6): the full summary, capped at 70ch. In two columns it is 0.9375rem at 1.58. Compact density uses 0.9375rem and 1.52.
- **Card headline** (Archivo, 640, 0.9375rem, 1.3): the one-line account on a card, clamped to two lines; 1.0625rem on a card 660px wide or more.
- **Card text** (Archivo, 400, `--card-text` 0.875rem, 1.5, `--ink-2`): the excerpt on a card; 0.8125rem in compact density.
- **Control** (Archivo, 540, 0.875rem): buttons and segments; a checked segment is 620. Timeline dot labels are 0.75rem at 540, and 680 when selected.
- **Label** (Archivo, 620, 0.8125rem): measure titles in `--ink-2`, the tone pill, the brush readout. Field labels are 560 at the same size.
- **Caption** (Archivo, 0.6875rem): key labels, count labels, the year under a dot, brush tick labels; the in-progress badge at 620.

### Named Rules
**The Two Faces Rule.** The serif is for period titles, headlines and large figures only. Text, labels, controls and small figures are Archivo. There is no uppercase and no added letter-spacing anywhere.

**The Tabular Figures Rule.** Any number that can change in place (scores, shares, counts, dates, range buttons) uses `font-variant-numeric: tabular-nums`.

Weights are tuned per role on the variable axis and several sit close together (600, 620, 640). Use the role weights above for new work.

## Layout

The component is a one-column (`minmax(0, 1fr)`), three-row grid that fills its container: the toolbar (auto), the main area (`minmax(0, 1fr)`), the timeline (auto). The main area is itself two rows: the card row takes the space left over and the detail panel sits under it. The component is an inline-size container named `strata`, the main area is a size container, and each card slot is a size container named `card`, so everything responds to the space it is given, not to the window.

- **Row padding.** `--pad` is set by the component from its own width: 2.2% of the width, kept between 24px and 32px. The toolbar, the first card, the detail panel and the row arrows all align to it. Safe-area insets are honoured on all four sides.
- **Toolbar.** One strip, 12px from the top: range presets and the custom-range button at the start, level centred, zoom and options at the end. Under 1180px the level labels shorten; under 940px the custom-range button drops its text and the slider narrows to 72px; under 820px the slider is hidden, leaving the minus and plus buttons; under 720px the strip wraps.
- **Card row.** Cards are separated by 14px. A card slot (card plus gap) is never narrower than 244px; below that the row hands over to the next level up. A range opens near 350px per slot. Rows 560px and wider always show at least two cards. Cards are positioned by transform and fade through a mask at both ends of the row.
- **Detail panel.** Open, it takes a fixed share of the main area, `clamp(232px, 53cqb, 480px)`, so the cards do not move as summaries arrive. The share is 49cqb when the main area is under 640px tall, and 59cqb capped at 620px when it is portrait. Folded, it is its header only. The body is one scroll region. With measures present, text sits beside them from 960px (1.25fr / 1fr). From 1240px the text runs in up to two columns with a 24px gap, and the body uses a 1.5fr / 1fr split.
- **Timeline.** `--timeline-height` is 64px (72px on coarse pointers) plus 8px above and below.
- **Density.** Compact lowers card padding from 16px to 13px and the card and reading sizes by one step.

### Named Rules
**The Own-Width Rule.** Size with container queries and `cqi`/`cqb`, not viewport units or width media queries. Media queries are for input and preference only (pointer, hover, reduced motion, forced colours).

**The Tighten By Height Rule.** A preview gives up lines as the card gets shorter. Under 540px the "Key themes" title is visually hidden and the chips hold one row. Under 440px the gaps tighten, the counts lose their hairline, the sparkline is 28px and, on a card 280px wide or more, the distribution key runs on one line as swatch, name, share. Under 300px the headline is one line and the sparkline 20px. In the preview, themes go under 250px, counts under 215px, and the measures and sparkline under 180px. In the expanded view, the full text scrolls in the card. Below 350px, the card body can also scroll to its supporting measures.

**The Fixed Share Rule.** The detail panel's height depends on the space, never on its content. Longer content scrolls inside it.

## Elevation & Depth

Depth is one step: white cards resting on paper. A hairline border does most of the work and one soft, two-layer shadow lifts the card off the ground. Popovers float higher. Nothing else casts a shadow, and the selected state is a border and a tint, not a deeper shadow.

### Shadow Vocabulary
- **Card** (`--shadow-card`: `0 1px 2px` at 6% and `0 6px 16px -8px` at 16% of a warm dark, `oklch(0.4 0.04 60)`; black at 30% and 50% in dark): period cards, the detail panel, row arrows.
- **Toolbar** (`0 1px 2px` of the same warm dark at 5%): the toolbar only.
- **Popover** (`0 14px 36px -10px var(--shadow), 0 2px 6px -2px var(--shadow)`): date-range and options popovers.
- **Thumb** (`0 1px 3px var(--shadow)`): the zoom slider's thumb.
- **Rings and inset lines** (`0 0 0 1px var(--accent)` around the selected card; `0 0 0 4px` of 22% accent around the selected dot; `inset 0 0 0 1px` for the brush track and the current-level segment): drawn edges, not elevation.

### Named Rules
**The One Card Shadow Rule.** Anything that is a sheet on the desk uses `--shadow-card` unchanged. Hover changes the border colour, not the shadow. An empty period has no fill and no shadow, so it reads as a gap.

**The Never Cut Dead Rule.** Content that continues past an edge fades, it is not cut. The card row fades through a mask across its padding at both ends; the detail body fades over its last 26px; a card excerpt that runs past its space fades its last line toward the end of the line.

## Shapes

Rounded, and rounder as the object gets larger: 2px on key swatches, 4px on the distribution bar and grips, 8px on segments, 9px on fields, 10px on buttons, 11px on the segmented track and source rows, 13px on the timeline window, 16px (`--radius`) on the toolbar, cards, detail panel and popovers. Full rounding is kept for pills (tone, badges, theme chips), the switch, row arrows and dots.

Borders are 1px hairlines. Orange edges that mark a window (timeline window, brush window) are 1.5px; dots and the slider thumb have 2px borders. A dashed border means nothing was recorded (empty card, empty dot). Grips are solid orange tabs with a 2px paper ring. Chart columns are square at the base and rounded 3px on top. Icons are drawn on one 16px grid in `currentColor` with a round stroke of 1.6px (1.35px when shown at 18px). Apart from `--radius`, radii are literals in the stylesheet.

## Components

### Toolbar
A white strip with a hairline, 16px corners and 6px padding. It holds every control; there is no second control band.

### Buttons
- **Shape:** 10px corners, `--target` tall, 12px inline padding, 1px hairline on card white, 0.875rem at 540.
- **Primary and active:** orange fill and border with `--on-accent` text. Used for the confirming action in a popover and for the custom-range button while a custom range is shown. Hover mixes 10% ink into the orange.
- **Quiet:** `--ink-2` text; the quick-range shortcuts in the date popover use 9px padding and 0.8125rem.
- **Icon button:** a borderless `--target` square in `--ink-2`; hover is an 8% ink tint; open is orange wash with orange ink.
- **States:** hover to `--paper-2` with a strong-line border over 120ms, on fine pointers only; press scales to 0.97; disabled is 35% to 45% opacity.

### Segmented control
A `--paper-2` track with 3px padding and 11px corners. Segments are `--ink-2` at 540; the checked segment is an orange fill with `--on-accent` text at 620. In Auto, the level the zoom has reached is a card-white segment with orange ink and a 1px orange-line inset edge. Each segment wraps a native radio input that covers the full height of the track. Used for range, level and the choices in the options popover.

### Zoom slider
A native range input between a minus and a plus icon button, 112px wide. The track is 4px; the part up to the value is orange. The thumb is an 18px card-white circle with a 2px orange border that grows to 1.12 while pressed. More detail is to the right.

### Period card
A white sheet with a hairline, 16px corners, the card shadow and `--card-pad` on three sides; the sparkline runs flush along the bottom edge. The title is the card's control and its target is the whole card.
- **Ready:** title, tone pill, headline, summary, distribution, counts, themes and sparkline, tightened by height as described in Layout. A preview that runs long fades its last line and offers *Read full summary*. *Show less* returns to the preview. As the card widens, its own width determines the split between text and measures. The reading area gains space and the sparkline spans the card.
- **Loading:** the title, the word "Summarising…" and skeleton bars (9px, `--line`) that pulse to 45% opacity over 1.4s.
- **Empty:** a dashed strong-line border, no fill, no shadow, a small run of marks with one missing, and "Nothing recorded" in second ink.
- **Failed:** a headline and a default "Try again" button.
- **Selected:** orange border plus a 1px orange ring, and a fill of 55% orange wash over card white. A selected empty card takes a solid orange border.
- **In progress:** a badge beside the title (orange wash, orange ink, 0.6875rem at 620). A period clipped by the range shows a quiet badge with its month count.
- **Hover:** the border darkens to strong line.

### Tone pill
A pill on the sentiment wash in the sentiment ink: an 8px dot of the sentiment colour, the name at 620, the signed score at 500 in tabular figures. Padding is 3px 10px 3px 8px.

### Distribution bar and key
One 8px bar with 4px corners, bands separated by 2px, most positive first, each at least 3px wide. Under it a key: an 8px swatch, the share at 640 in ink, the name at 0.6875rem in second ink. On a short card the key runs on one line. In the detail panel the key reads across (swatch, name, share) at 0.8125rem.

### Counts
Up to three figures above a hairline: a 16px icon in third ink, the figure at 0.9375rem and 640, and what it counts at 0.6875rem.

### Theme chips
Up to three pills (2px 9px, 0.75rem at 540) on the wash and in the ink of the card's sentiment, under a small "Key themes" title. The list is limited to two rows, and to one row with the title visually hidden on a card under 540px tall.

### Sparkline
Volume across the period as a smooth line, 1.75px, in the card's sentiment colour, over a fill of the same colour fading from 34% to nothing. The curve is drawn across its own range, with a floor on that range so a series that barely moves stays nearly flat. 38px tall, shrinking to 28px and 20px as the card loses height.

### Card row and arrows
The row can be dragged, wheeled, pinched and driven from the keyboard. A round arrow sits at each end. The disc is always `--arrow` (36px) across, card white with a hairline and the card shadow; the button around it is `--arrow-target` (36px with a fine pointer, 44px with a coarse one), with a 4px larger hit area. An arrow with nowhere to go fades out. Press scales to 0.94.

### Detail panel
A white sheet with the card's border, corners and shadow.
- **Header:** the period's name in the serif (1.375rem, 620), the level and dates in second ink at 0.8125rem, the in-progress badge, a "Part of" trail of underlined links to the parent periods, and a toggle that folds the panel. Folded, the header shows the headline as a one-line teaser. Under 820px the header drops the level, the date range, the "through" date in the badge and the "Part of" label.
- **Reading text:** the serif headline, then the summary at reading size. When displayed beside measures, the text can run in two columns from 1240px.
- **Sentiment ring:** available as an optional panel. A 104px ring with an 11-unit stroke carries one arc per band. The largest band's share and name are in the centre, with the signed score, tone and key beside it.
- **Measures:** a grid of sections with columns at least 12rem wide when space allows. The default panels show changes from the previous period, counts and themes beyond those already shown on the card, volume, supporting figures, coverage and links to child periods when available.
- **States:** loading shows skeleton lines; empty and failed show a short message and actions. A period not generated yet says so under its name, with one default button for the rest of the range. A custom range that is there has a *Regenerate* button in the header, before the toggle.

### Range states
One state for the whole range, in place of the cards, set directly on the paper: nothing is laid on the desk yet, so there is no sheet.
- **Layout:** a column at most 44rem wide, centred in the main area a little above the middle, left-aligned inside. A serif title at 1.75rem and 600, one or two sentences in second ink at reading size, then the actions 12px below.
- **Nothing to summarise:** the empty mark at 40px above the title, a plain statement of the dates with nothing recorded, and the host's action as a default button. No primary button: there is nothing for the component to do.
- **Guided start:** the dates, the number of summaries in ink at 620, the plan, then the one primary button with the wait beside it in second ink at 0.875rem. For a custom range the button names the exact dates and there is no plan.
- **The plan:** a row for each level, label at 560, then a cell for each period spanning the months it covers on one shared grid, so a quarter sits under its three months. Cells are 16px tall with 4px corners and a mid-line border on card white; a period with nothing recorded is a dashed gap. Tabular figures throughout.
- **Notice:** for a partly generated range, a strip above the cards with the accent line, an orange wash, card corners and 0.875rem text: the count in ink at 620, the levels in second ink, and *Generate the rest* as the primary button. It is a statement with one action, not a control band, and it goes when nothing is missing.

### Generation panel
While summaries are being written the panel under the cards is the generation, on the detail panel's sheet and at its height, opened even if the reader had folded it.
- **Header:** *Generating summaries* in the serif, "5 of 19 written" and the wait left in second ink, and *Cancel* as a default button at the end. Under 820px the count stays and the wait drops.
- **Progress line:** a native `<progress>` 3px tall across the sheet under the header, orange on a hairline track, in place of the header's rule.
- **Rounds:** the plan again with 14px cells on `--paper-2`: written cells fill orange over 240ms, the round being written pulses its unwritten cells, rounds still to come are in third ink, and each row ends with "5 of 12". Beside it from 940px, and under it below that, the summaries written so far, the latest first, as hairline rows of name and headline.
- **Single summary:** a custom range shows *Writing the summary for …* in the serif over skeleton lines, with the dates and the wait in the header.
- **Stopped:** the header reads *Generation stopped* with no Cancel. A serif line says how many were not written, a sentence gives the reason and what was kept, then *Try again* (primary) and *Keep what arrived*. The rounds stay underneath as they stood.
- **Cards and dots:** a period not generated yet has ruled, unfilled skeleton lines that do not pulse and a dotted ring for a dot; one being generated has the loading skeleton and a pulsing dot.

### Timeline
A 2px hairline with one dot per period of the level on screen.
- **Dots:** 14px circles with a 2px strong-line border on paper. Inside the window the border is orange on card white. Empty periods are an open ring of the same size with a dashed border and no fill. The selected dot is solid orange with a 4px ring of 22% orange, and its label is orange ink at 680. Hover scales the mark to 1.2.
- **Window:** a 1.5px orange outline with 13px corners over 70% orange wash, covering the periods whose cards are on screen. Dragging it pans the row.
- **Handles:** a grip at each edge, drawn as a solid orange tab, 8px by 28px with 4px corners and a 2px paper ring; it darkens to orange ink on hover and while dragged, and widens to 1.15 on hover. The grip zone is 18px, and up to 44px on coarse pointers where the dots leave room. Dragging a handle changes how many cards are shown.

### Custom-range brush
For a custom range the dots give way to the history the range was cut from: a 22px card-white track with a hairline edge and month ticks (year starts in strong line with a bolder label), a 30px window with a 1.5px orange border over 16% orange, matching grips (8px by 24px), and a readout above of the dates and the day count.

### Popovers and fields
A card-white sheet with a hairline, 16px corners, 16px padding and the popover shadow, 340px wide (388px for options) and never wider than the component less 24px. The title is in the serif at 1.125rem. Date fields are at least `--target` tall with a strong-line border and 9px corners; an invalid field takes the Field Red border and a message under it. Source options are hairline rows with 11px corners that take an orange border and orange wash when chosen. Switches are 40 by 24px pills, strong line when off and orange when on, with an 18px thumb.

### Motion
- **Glide.** When the row is sent somewhere (an arrow, a dot, a zoom step) it travels there in 340ms on a quartic ease-out, `1 - (1 - t)^4`, moving the zoom position and the place in time together and coming to rest on a whole number of cards.
- **Level merge.** Going coarser, the outgoing cards move 42% of the way toward the middle of their parent, shrink to 0.94 and fade over 300ms; the parent cards fade in from 0.965 over 360ms.
- **Level split.** Going finer, the parent cards grow to 1.02 and fade over 260ms on a plain ease-out; the children open out from the parent's middle, from 0.94, over 380ms. The outgoing layer is removed after 380ms.
- **Easing.** `--ease-out` is `cubic-bezier(0.23, 1, 0.32, 1)`. Level changes animate opacity, translate and scale only.
- **Generation.** Starting a first run brings the cards up one after another, 45ms apart, over 360ms. A summary that arrives while its card is on screen settles in over 320ms from 6px lower and a 3px blur; a row in the written list does the same over 280ms. Plan cells change colour over 240ms and the progress line grows over 300ms. The range states, the notice and the generation panel fade in over 200ms.
- **Small changes.** Hover and press 120ms; segments, dots and switches 140ms; card border and tint 160ms; popovers open in 180ms from 0.96; the detail body fades in over 200ms.
- **Reduced motion.** The glide is skipped and the row jumps to its target. The outgoing level is not drawn and the incoming one does not animate. Popovers fade in 140ms with no scale, the detail body does not fade in, skeletons do not pulse, and the switch thumb does not slide. Cards do not come up in sequence, an arriving summary fades in over 160ms without moving, and plan cells and dots do not pulse.

### Accessibility
- Focus is a 2px ink outline offset 2px on every control; a card shows it around the whole card, a segment around the segment.
- Targets are `--target`: 40px with a fine pointer, 44px with a coarse one. Smaller drawn marks (row arrows, grips, dots) have a larger hit area.
- Segmented controls are radio groups of native inputs; the zoom control is a native range input with a spoken value; window and brush handles are sliders with spoken values.
- The card row, the timeline and the brush answer the arrow keys, Home and End.
- The selected card and dot carry `aria-current`; loading cards and the loading panel carry `aria-busy`; a failed summary is announced as an alert and a date problem as a status.
- A generation is announced through a polite status: what is being generated when it starts, each round as the one before it finishes, and how it ended ("All 19 summaries are ready.", or how many were kept after a cancel). A failure is an alert. The progress line is a native `<progress>` with a name and is never focused.
- Focus follows a generation: to the panel when it starts, to *Try again* when it fails, and when the panel goes, to the guided start, the notice's button or the selected card, if focus was inside the panel.
- The rounds are an ordered list and the round being written carries `aria-current="step"`. The plan's cells are decoration; the counts beside them are the text.
- State that is drawn is also said: hidden text gives a card's level and status, a tone pill's score, and a trend mark's direction; the ring has a text title listing every band.
- Hover styles apply only with `(hover: hover) and (pointer: fine)`.
- Under forced colours, selection and the windows are outlined in the system highlight, sentiment marks keep their colours, and the row's edge mask is removed.

## Do's and Don'ts

### Do:
- **Do** set colours through the tokens and give both schemes with `light-dark()`; expose anything a host may need as `--strata-*`.
- **Do** put a sentiment's word and value beside its colour, every time.
- **Do** colour sentiment through `data-tone` and the `--tone`, `--tone-ink` and `--tone-wash` properties.
- **Do** keep orange for the reader's choice: selection, the window, checked and primary controls.
- **Do** use the serif for period titles, headlines and large figures, and Archivo for everything else.
- **Do** size interactive things from `--target`, and align to the row with `--pad`.
- **Do** let a card tighten by height with container queries, keep every part as long as it can, and cut text to whole lines with the last line faded.
- **Do** use `--shadow-card` for sheets on the desk and `--radius` for their corners.
- **Do** animate level changes with opacity, translate and scale, and give a reduced-motion path that jumps.

### Don't:
- **Don't** show a sentiment colour on its own, as a dot, a border or a fill, without its name and figure.
- **Don't** colour timeline dots by sentiment; they are neutral or orange.
- **Don't** use orange to mean a sentiment, or add a fourth sentiment hue or a second accent. The accent is never green.
- **Don't** hand-pick sentiment inks or washes; derive them from the three hues.
- **Don't** set body text, labels or controls in the serif, and don't use uppercase or letter-spaced labels.
- **Don't** deepen the shadow to show selection or hover; change the border and the tint.
- **Don't** let the detail panel's height follow its content.
- **Don't** add a second control band, a header or a footer; new controls go in the toolbar or a popover. The notice of missing summaries is a statement with one action and goes when it is no longer true.
- **Don't** put more than one primary button in the main area, and don't generate anything the reader has not asked for.
- **Don't** block the cards behind a spinner while summaries are written; each card fills in as its summary arrives.
- **Don't** use viewport units or width media queries for layout; the component may not be full-window in a host.
