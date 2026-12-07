# Record, metric and summary shapes, and storage

These live in the implementation guide, which is the only copy:

`node_modules/strata-timeline/docs/IMPLEMENTATION-GUIDE.md`, or https://github.com/abhi-sama/strata-timeline/blob/main/docs/IMPLEMENTATION-GUIDE.md

| Need | Guide section |
| --- | --- |
| Labelled record shape, how counts, sentiment, theme shares and trends are computed | *Represent records, metrics, and summaries* |
| Table or key design, scope, leases, job state | *Store snapshots and job state* |
| DynamoDB table and queries | `### DynamoDB` |
| Postgres schema and queries | `### Postgres` |
| Claiming jobs, atomic publication, ancestor invalidation, custom-range caching | *Publish and serve results* |
| What the component finally receives | The package README, section *The request* (`PeriodSummary` and `metrics`) |

Pick the store the host already runs. The guide gives two worked examples; follow whichever is closer and keep the scope and generation-key rules from *Store snapshots and job state*.
