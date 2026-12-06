import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';

/**
 * Builds the package as plain ES modules, one file per source module, so an
 * app that imports `./song` loads none of the score engine and the other way
 * round. The package has no dependencies to leave external.
 */
export default defineVanillaLibConfig({
  entry: {
    index: 'src/index.ts',
    'score/index': 'src/score/index.ts',
    'song/index': 'src/song/index.ts',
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
