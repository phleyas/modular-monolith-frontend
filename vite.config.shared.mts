import { resolve } from 'node:path';
import { defineConfig, type UserConfig } from 'vite';
import { defineConfig as defineTest } from 'vitest/config';

const alias = Object.fromEntries(
  ['air-quality', 'open-api', 'repositories', 'shared'].map(n => [
    `@frontend/${n}`,
    resolve(import.meta.dirname, `libs/${n}/src/index.ts`),
  ])
);

export const appConfig = (dir: string, define: Record<string, string>) =>
  defineConfig(({ command }): UserConfig => ({
    root: dir,
    css: { postcss: resolve(import.meta.dirname) },
    publicDir: resolve(dir, 'public'),
    resolve: { alias },
    define: Object.fromEntries(
      Object.entries(define).map(([k, v]) => [k, JSON.stringify(v)])
    ),
    build: { outDir: resolve(dir, `../../dist/apps/${dir.split('/').pop()}/browser`), emptyOutDir: true },
    esbuild: command === 'build' ? { drop: ['debugger'] } : {},
  }));

export const testConfig = defineTest({
  resolve: { alias },
  test: {
    include: ['{apps,libs}/*/src/**/*.test.ts'],
    environment: 'happy-dom',
    watch: false,
  },
});
