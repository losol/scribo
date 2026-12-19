import { defineReactLibConfig } from '@eventuras/vite-config/react-lib';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Builds the entry as plain ES modules, one file per source module. React and
 * scribo-book-core are left external; tests run against the core's source.
 */
export default defineConfig(({ command }) =>
  defineReactLibConfig({
    entry: {
      'reader/index': 'src/reader/index.ts',
    },
    useSWC: false,
    preserveUseClientDirectives: false,
    viteConfig: {
      ...(command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } }),
    },
  })
);
