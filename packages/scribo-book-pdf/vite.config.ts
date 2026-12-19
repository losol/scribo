import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';

/**
 * Builds the package as plain ES modules, one file per source module. The
 * book core and the PDF writer are left external.
 */
export default defineVanillaLibConfig({
  entry: { index: 'src/index.ts' },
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
