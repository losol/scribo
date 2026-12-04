import { defineReactLibConfig } from '@eventuras/vite-config/react-lib';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Builds the React bindings as plain ES modules. Every dependency and peer
 * dependency in package.json, the core included, is left external; tests run
 * against the core's source.
 */
export default defineConfig(({ command }) =>
  defineReactLibConfig({
    entry: { index: 'src/index.tsx' },
    useSWC: false,
    preserveUseClientDirectives: false,
    viteConfig: command === 'build' ? {} : { resolve: { alias: workspaceSourceAliases } },
  })
);
