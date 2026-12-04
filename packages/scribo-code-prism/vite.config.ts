import { defineVanillaLibConfig } from '@eventuras/vite-config/vanilla-lib';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

export default defineConfig(({ command }) =>
  defineVanillaLibConfig({
    entry: 'src/index.ts',
    // Tests run against the core's source; the build leaves it external.
    viteConfig: command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } },
  })
);
