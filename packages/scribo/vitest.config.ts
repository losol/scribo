import { defineConfig } from 'vitest/config';
import { workspaceSourceAliases } from '../../vite.workspace.ts';

export default defineConfig({
  resolve: { alias: workspaceSourceAliases },
  test: { environment: 'node' },
});
