import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';

/**
 * Builds the core as plain ES modules, one file per source module, so an app
 * only loads the entries it imports. Every dependency and peer dependency in
 * package.json is left external. The core has no React; that is
 * `@eventuras/scribo-react`.
 */
export default defineVanillaLibConfig({
  entry: {
    index: 'src/index.ts',
    'markdown/index': 'src/markdown/index.ts',
    'extensions/heading': 'src/extensions/heading.ts',
    'extensions/quote': 'src/extensions/quote.ts',
    'extensions/list': 'src/extensions/list.ts',
    'extensions/checklist': 'src/extensions/checklist.ts',
    'extensions/link': 'src/extensions/link.ts',
    'extensions/code': 'src/extensions/code.ts',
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
