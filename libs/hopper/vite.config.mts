/// <reference types='vitest' />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';

export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/libs/hopper',
  plugins: [react(), nxViteTsPaths()],
  test: {
    name: 'hopper',
    watch: false,
    globals: true,
    environment: 'jsdom',
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    reporters: ['default'],
    testTimeout: process.env.STRYKER_MUTATOR_WORKER ? 600000 : 60000,
    coverage: { reportsDirectory: '../../coverage/libs/hopper', provider: 'v8' as const },
  },
}));
