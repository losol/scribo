import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

// The app is a static single-page app with hash routes and relative asset
// paths, so the build can be served from any folder of any host.
//
// Tests and the dev server read the workspace's scribo packages from source;
// the build bundles their built files, as a consumer gets them, so the
// packages have to be built first (`pnpm -r build` does it in order).
export default defineConfig(({ command }) => ({
  base: './',
  plugins: [tailwindcss(), react()],
  resolve: {
    // Ratio UI brings React as a peer; keep one copy in the bundle.
    dedupe: ['react', 'react-dom'],
    alias: command === 'build' ? [] : workspaceSourceAliases,
  },
  server: { port: 5183 },
  preview: { port: 4183 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
