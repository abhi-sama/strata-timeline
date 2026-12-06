---
version: 1
slug: "src-stratatimeline-tsx"
primary_target: "src/StrataTimeline.tsx"
related_targets: []
---

# Strata Timeline: the component surface

Scope: the whole component, rendered alone and edge to edge. Mode: Operate.

Audience and job: field medical readers at a laptop, desktop or iPad who pick a span of time, read what happened in it, and step up or down a level to tell a blip from a trend. No page chrome: no header, nav, login or footer.

This is a redesign. The owner rejected the first design (a stacked multi-row rail under a single summary) and supplied five concept images and a written brief. The direction below comes from that brief; no interview was held. The earlier look is an anti-reference, not a base.

## Direction contract

THESIS: Zoom is abstraction, and a period is a card. The periods of one level sit side by side; zooming out fits more of them and then swaps them for the level above, each parent arriving where its children were. Sentiment is the first thing a card says, in colour, word and figure.

OWN-WORLD: A reading desk. Warm near-white paper, white cards with a hairline and a soft shadow, one burnt orange for what the reader has chosen (selected card, timeline window, checked control), and three sentiment colours that mean one thing each everywhere: green positive, amber mixed, red negative. A serif (Source Serif 4) for period titles, headlines and large figures; a grotesque (Archivo) for text and controls.

STORY: The reader lands on the latest months as cards, sees at a glance which were good and which were not, reads the selected month in full underneath, then zooms out and watches the months close into the quarter built from them.

FIRST VIEWPORT: One compact toolbar at the top: range, custom, level, zoom, options. Then the row of cards. Then the selected period in full: its summary beside a sentiment ring, top themes, figures and coverage. Then one line of dots along the bottom with a window over the periods on screen.

FORM: Card carousel over a brushed line timeline. The full summary lives in a panel under the row, open by default and foldable, so the 150 to 200 words are always in view and the cards can still run tall when the reader wants them to.

DECISIONS:
- Full summary: detail panel under the cards (open by default, foldable), not inside every card. Cards show a whole-line excerpt. At a wide zoom, where a card has the row nearly to itself, the card holds the text beside its measures.
- Zoom control: in the top toolbar only, not beside the timeline.
- Light is the default whatever the system prefers; dark and system are options.
- The timeline's dots stay neutral or accent. They do not carry sentiment, so the orange accent and the amber of a mixed period never sit side by side as dots.

FINISH: reviewed against the five concepts, documented in DESIGN.md, screenshots refreshed.
