import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node18',
  clean: true,
  // MCP servers run as an executable over stdio.
  banner: { js: '#!/usr/bin/env node' },
});
