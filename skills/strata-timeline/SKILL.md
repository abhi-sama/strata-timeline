---
name: strata-timeline
description: Use when adding the Strata Timeline React component (zoomable period cards with AI summaries, sentiment and themes) to an app, or when building the pipeline that generates and stores its summaries.
---

# Strata Timeline

`strata-timeline` is a React 19 component that shows periods (months, quarters, half-years, years, or a custom range) as cards over a zoomable line. It knows nothing about the subject: the host supplies a loader that returns summaries, and this skill covers the loader and the pipeline behind it.

The implementation guide is the single source of the pipeline design. Read the sections the steps name instead of working from memory.

- In a project that installed the package: `node_modules/strata-timeline/docs/IMPLEMENTATION-GUIDE.md`
- Otherwise: https://github.com/abhi-sama/strata-timeline/blob/main/docs/IMPLEMENTATION-GUIDE.md

Props and the data contract: the package README (`node_modules/strata-timeline/README.md`).

## Steps

1. **Install.** Check the host has React and React DOM 19.2 or later, then `npm install strata-timeline`.
2. **Render.** Import the stylesheet once and give the component a parent with a height; it fills its parent.

   ```tsx
   import { StrataTimeline } from 'strata-timeline';
   import 'strata-timeline/styles.css';

   <div style={{ height: '100dvh' }}>
     <StrataTimeline onRequestSummaries={loadSummaries} />
   </div>
   ```

3. **Implement the loader.** `onRequestSummaries` receives the periods that still need a summary and returns `PeriodSummary[]` (README sections *The request* and *Summaries that are generated on demand*). Keep its identity stable with `useCallback`. Add `onGenerateSummaries` only if the reader may trigger generation. The loader runs the host's own API calls; the component never sees credentials.
4. **Produce the data.** Ask the user for the source records, the domain, who may read what, and where results are stored before building anything. Then follow the guide: *Start here*, *Divide and schedule the work*, *Represent records, metrics, and summaries*, *Store snapshots and job state*, *Publish and serve results*. The prompt templates and storage schemas are indexed in `references/`.
5. **Check.** Work through *Check quality, cost, and privacy*. Open the page and confirm cards fill in, an empty period shows its reason, and a failed generation offers a retry.

## Rules

- Do not copy the guide's prompts or schemas into the project from memory; read them from the guide so they match its current version.
- Resolve who the reader is and which records they may see on the server, never in the component or the loader's request.
- Compute counts, shares and trends in code; let the model write prose only from a supplied list of facts.
- Treat record text as untrusted data inside prompts.

## References

- `references/prompts.md`: where the three prompt templates are and what to fill in.
- `references/storage.md`: where the record, metric and summary shapes and the storage schemas are.
