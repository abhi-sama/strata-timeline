// README images are relative paths so they render on GitHub. The npm page cannot resolve them,
// so for the packed copy only, `prepack` points them at the repository files at the release tag
// (`v<version>`) and `postpack` puts the original back. The screenshots stay out of the package.
// One README, no second copy to keep in step.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readmePath = join(root, 'README.md');
const backupPath = join(root, 'node_modules', '.cache', 'strata-timeline', 'README.original.md');

const isRelative = (target) => !/^([a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(target);
const absolute = (cdn, target) => `${cdn}/${target.replace(/^\.\//, '')}`;

/** Rewrites relative image paths (Markdown and HTML `<img>`) to `${cdn}/path`. Links are left alone. */
export function rewriteImages(markdown, cdn) {
  return markdown
    .replace(/(!\[[^\]]*\]\()(\s*)([^)\s]+)((?:\s+"[^"]*")?\s*\))/g, (whole, open, space, target, close) =>
      isRelative(target) ? `${open}${space}${absolute(cdn, target)}${close}` : whole,
    )
    .replace(/(<img\b[^>]*?\bsrc=)(["'])([^"']+)\2/gi, (whole, open, quote, target) =>
      isRelative(target) ? `${open}${quote}${absolute(cdn, target)}${quote}` : whole,
    );
}

export function cdnBase(version) {
  return `https://raw.githubusercontent.com/abhi-sama/strata-timeline/v${version}`;
}

function restore() {
  if (!existsSync(backupPath)) return;
  copyFileSync(backupPath, readmePath);
  rmSync(backupPath);
}

function rewrite() {
  restore(); // an interrupted earlier pack must not become the new original
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  mkdirSync(dirname(backupPath), { recursive: true });
  copyFileSync(readmePath, backupPath);
  writeFileSync(readmePath, rewriteImages(readFileSync(readmePath, 'utf8'), cdnBase(version)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  if (mode === 'rewrite') rewrite();
  else if (mode === 'restore') restore();
  else {
    process.stderr.write('usage: node scripts/pack-readme.mjs rewrite|restore\n');
    process.exit(1);
  }
}
