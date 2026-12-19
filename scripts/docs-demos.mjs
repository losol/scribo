/*
 * The demo sites of the packages, as the docs site carries them. Shared by
 * build-docs.mjs and docs-screenshots.mjs.
 */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');

/** Each demo, and the path it is served under on the docs site. */
export const DEMOS = [
  { name: 'markdown', package: 'packages/scribo-markdown', path: '/demo/markdown/' },
  { name: 'chords', package: 'packages/scribo-chords', path: '/demo/chords/' },
  { name: 'notation', package: 'packages/scribo-notation', path: '/demo/notation/' },
  { name: 'books', package: 'packages/scribo-book-react', path: '/demo/books/' },
];

/** Runs a command and stops the script if it fails. */
export function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`\nFailed: ${command} ${args.join(' ')}`);
    process.exit(result.status ?? 1);
  }
}

/**
 * Builds every demo into `siteDir`, under its path. The packages' own
 * `vite.config.site.ts` is used as it is: the base and the output folder are
 * given on the command line, so `pnpm build:site` in a package still builds
 * for `/` into its own folder.
 */
export function buildDemos(siteDir) {
  for (const demo of DEMOS) {
    const cwd = join(root, demo.package);
    run(
      process.execPath,
      [
        join(cwd, 'node_modules/vite/bin/vite.js'),
        'build',
        '--config',
        'vite.config.site.ts',
        '--base',
        demo.path,
        '--outDir',
        join(siteDir, demo.path),
        '--emptyOutDir',
      ],
      cwd
    );
  }
}
