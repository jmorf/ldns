import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [svelte()],
  resolve: { conditions: ['browser'], alias: { '$lib': resolve('./src/lib') } },
  test: { include: ['src/**/*.test.ts'] }
});
