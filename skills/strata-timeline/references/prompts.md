# Prompt templates

The templates live in the implementation guide, which is the only copy. Read them there:

`node_modules/strata-timeline/docs/IMPLEMENTATION-GUIDE.md`, or https://github.com/abhi-sama/strata-timeline/blob/main/docs/IMPLEMENTATION-GUIDE.md

| Template | Guide section | Use it to |
| --- | --- | --- |
| 1. Label one source record | `### 1. Label one source record` under *Use three prompt templates* | Classify one record's sentiment and themes, once per record revision |
| 2. Write one month | `### 2. Write one month` | Write a month's headline and summary from supplied facts |
| 3. Roll up children or write a custom range | `### 3. Roll up children or write a custom range` | Write a quarter, half-year, year or custom range from its children's prose and its own facts |

Fill the five shared placeholders once per source and keep them in the project's config: `domain_description`, `record_noun`, `theme_list`, `audience`, `tone`.

Also read `### Specialise the prompts` and `### Worked example with fictional field-medical notes` before adapting the templates to a new domain.
