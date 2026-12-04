import { defineReactLibConfig } from '@eventuras/vite-config/react-lib';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Vite configuration for building the Scribo library.
 * For the demo site, see vite.config.site.ts
 */
export default defineConfig(({ command }) =>
  defineReactLibConfig({
    entry: {
      main: 'src/main.tsx',
      schedule: 'src/nodes/schedule/index.ts',
      callout: 'src/nodes/callout/index.ts',
    },
    useSWC: false,
    // The dependencies in package.json are left out of the bundle by the
    // preset: Lexical, and the Scribo packages this one is a preset of.
    // Tests run against those packages' source; the build leaves them external.
    viteConfig: command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } },
  })
);
