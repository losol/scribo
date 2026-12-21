import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';

/**
 * Builds the package as plain ES modules, one file per source module, so an
 * app that imports `./book` loads none of the layout and the other way
 * round. Its one dependency, the text setter, is left external.
 */
export default defineVanillaLibConfig({
  entry: {
    index: 'src/index.ts',
    'book/index': 'src/book/index.ts',
    'templates/index': 'src/templates/index.ts',
    'grid/index': 'src/grid/index.ts',
    'layout/index': 'src/layout/index.ts',
    'validate/index': 'src/validate/index.ts',
    'suggest/index': 'src/suggest/index.ts',
    'plan/index': 'src/plan/index.ts',
  },
  viteConfig: {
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
});
