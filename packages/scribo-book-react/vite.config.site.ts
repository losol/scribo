import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Vite configuration for the demo: `pnpm dev` serves it, `pnpm build:site`
 * builds it to `dist-site` and `pnpm preview` serves that build. The demo is
 * not part of the published package.
 */
export default defineConfig({
  plugins: [react()],
  // The demo is built from the workspace packages' source, so it needs no
  // build of them first.
  resolve: { alias: workspaceSourceAliases },
  build: {
    outDir: 'dist-site',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
      },
    },
  },
});
