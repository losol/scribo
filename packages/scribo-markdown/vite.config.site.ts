import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

/**
 * Vite configuration for building the demo site.
 * Used explicitly via: vite build --config vite.config.site.ts
 */
export default defineConfig({
  plugins: [react()],
  // The demo is built from the workspace packages' source, so it needs no
  // build of them first.
  resolve: { alias: workspaceSourceAliases },
  build: {
    outDir: 'dist/site',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
    },
  },
});
