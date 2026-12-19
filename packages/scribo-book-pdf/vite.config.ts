import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Builds the package as plain ES modules, one file per source module. The
 * book core and the PDF writer are left external; tests run against the
 * core's source.
 */
export default defineConfig(({ command }) =>
  defineVanillaLibConfig({
    entry: { index: 'src/index.ts' },
    viteConfig: {
      ...(command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } }),
      build: {
        rollupOptions: {
          output: {
            preserveModules: true,
            preserveModulesRoot: 'src',
            entryFileNames: '[name].js',
          },
        },
      },
    },
  })
);
