import { resolve } from 'node:path';
import type { Alias } from 'vite';

const core = resolve(import.meta.dirname, 'packages/scribo-core/src');
const codePrism = resolve(import.meta.dirname, 'packages/scribo-code-prism/src');
const react = resolve(import.meta.dirname, 'packages/scribo-react/src');
const musicCore = resolve(import.meta.dirname, 'packages/scribo-music-core/src');
const chords = resolve(import.meta.dirname, 'packages/scribo-chords/src');
const notation = resolve(import.meta.dirname, 'packages/scribo-notation/src');
const bookCore = resolve(import.meta.dirname, 'packages/scribo-book-core/src');
const bookReact = resolve(import.meta.dirname, 'packages/scribo-book-react/src');
const bookPdf = resolve(import.meta.dirname, 'packages/scribo-book-pdf/src');

/**
 * Resolves the workspace's own packages to their source, for tests and the
 * dev server. The packages publish built files, so without this a package's
 * tests would run against whatever build of its dependencies happens to be in
 * `dist`, or fail when there is none. Builds do not use it: they leave the
 * packages external and read their types from `dist`, which `pnpm -r build`
 * produces in dependency order.
 *
 * To test against the built packages instead, as a consumer gets them, build
 * first and set `SCRIBO_TEST_BUILT_PACKAGES=1`.
 */
export const workspaceSourceAliases: Alias[] = process.env.SCRIBO_TEST_BUILT_PACKAGES
  ? []
  : [
      { find: /^@eventuras\/scribo-core$/, replacement: `${core}/index.ts` },
      { find: /^@eventuras\/scribo-core\/markdown$/, replacement: `${core}/markdown/index.ts` },
      {
        find: /^@eventuras\/scribo-core\/extensions\/([a-z]+)$/,
        replacement: `${core}/extensions/$1.ts`,
      },
      { find: /^@eventuras\/scribo-code-prism$/, replacement: `${codePrism}/index.ts` },
      { find: /^@eventuras\/scribo-react$/, replacement: `${react}/index.tsx` },
      { find: /^@eventuras\/scribo-music-core$/, replacement: `${musicCore}/index.ts` },
      {
        find: /^@eventuras\/scribo-music-core\/(score|song)$/,
        replacement: `${musicCore}/$1/index.ts`,
      },
      { find: /^@eventuras\/scribo-book-pdf$/, replacement: `${bookPdf}/index.ts` },
      { find: /^@eventuras\/scribo-book-core$/, replacement: `${bookCore}/index.ts` },
      {
        find: /^@eventuras\/scribo-book-core\/(book|templates|grid|layout|validate|suggest|plan)$/,
        replacement: `${bookCore}/$1/index.ts`,
      },
      {
        find: /^@eventuras\/scribo-book-react\/(reader)$/,
        replacement: `${bookReact}/$1/index.ts`,
      },
      { find: /^@eventuras\/scribo-chords$/, replacement: `${chords}/index.ts` },
      { find: /^@eventuras\/scribo-chords\/react$/, replacement: `${chords}/react/index.ts` },
      { find: /^@eventuras\/scribo-chords\/markdown$/, replacement: `${chords}/markdown.ts` },
      { find: /^@eventuras\/scribo-chords\/style\.css$/, replacement: `${chords}/style.css` },
      { find: /^@eventuras\/scribo-notation$/, replacement: `${notation}/index.ts` },
      { find: /^@eventuras\/scribo-notation\/react$/, replacement: `${notation}/react/index.ts` },
      { find: /^@eventuras\/scribo-notation\/markdown$/, replacement: `${notation}/markdown.ts` },
      { find: /^@eventuras\/scribo-notation\/style\.css$/, replacement: `${notation}/style.css` },
    ];
