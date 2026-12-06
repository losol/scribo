import { readFileSync } from 'node:fs';
import { defineReactLibConfig } from '@eventuras/vite-config/react-lib';
import { defineConfig, type Plugin } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Ships `src/style.css` as `dist/style.css`, as written. No module imports the
 * stylesheet, so the entries without React or a DOM stay free of it; an app
 * imports `@eventuras/scribo-notation/style.css` itself.
 */
function stylesheet(): Plugin {
  return {
    name: 'scribo-notation-stylesheet',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'style.css',
        source: readFileSync('src/style.css', 'utf8'),
      });
    },
  };
}

/**
 * Builds the four entries as plain ES modules, one file per source module, so
 * `./score` loads no Lexical and `.` loads no React. Every dependency and peer
 * dependency in package.json, the core included, is left external; tests run
 * against the core's source.
 */
export default defineConfig(({ command }) =>
  defineReactLibConfig({
    entry: {
      index: 'src/index.ts',
      'score/index': 'src/score/index.ts',
      markdown: 'src/markdown.ts',
      'react/index': 'src/react/index.ts',
    },
    useSWC: false,
    preserveUseClientDirectives: false,
    viteConfig: {
      plugins: [stylesheet()],
      ...(command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } }),
    },
  })
);
