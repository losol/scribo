import { defineReactLibConfig } from '@eventuras/vite-config/react-lib';

/**
 * Builds the core as plain ES modules, one file per source module, so an app
 * only loads the entries it imports. Every dependency and peer dependency in
 * package.json is left external.
 */
export default defineReactLibConfig({
  entry: {
    index: 'src/index.ts',
    'markdown/index': 'src/markdown/index.ts',
    'react/index': 'src/react/index.tsx',
    'extensions/heading': 'src/extensions/heading.ts',
    'extensions/quote': 'src/extensions/quote.ts',
    'extensions/list': 'src/extensions/list.ts',
    'extensions/link': 'src/extensions/link.ts',
    'extensions/code': 'src/extensions/code.ts',
  },
  useSWC: false,
  preserveUseClientDirectives: false,
});
