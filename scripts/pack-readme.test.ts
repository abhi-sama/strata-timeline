import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ES module script without declarations
import { cdnBase, rewriteImages } from './pack-readme.mjs';

const cdn = cdnBase('1.2.3');

describe('rewriteImages', () => {
  it('points relative Markdown images at the repository files at the release tag', () => {
    expect(rewriteImages('![Months](docs/screenshots/a.png)', cdn)).toBe(
      '![Months](https://raw.githubusercontent.com/abhi-sama/strata-timeline/v1.2.3/docs/screenshots/a.png)',
    );
  });

  it('handles several images in a table row and ./ prefixes', () => {
    const out = rewriteImages('| ![a](docs/a.png) | ![b](./docs/b.png "Title") |', cdn);
    expect(out).toBe(
      `| ![a](${cdn}/docs/a.png) | ![b](${cdn}/docs/b.png "Title") |`,
    );
  });

  it('rewrites relative HTML img sources', () => {
    expect(rewriteImages('<img alt="x" src="docs/a.png" width="300">', cdn)).toBe(
      `<img alt="x" src="${cdn}/docs/a.png" width="300">`,
    );
  });

  it('leaves absolute images and links alone', () => {
    const text = '![x](https://example.com/a.png) [guide](docs/IMPLEMENTATION-GUIDE.md) ![y](//cdn.example/y.png)';
    expect(rewriteImages(text, cdn)).toBe(text);
  });
});
