/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vite.config.mts' },
  mutate: [
    'src/**/*.ts',
    '!src/**/*.spec.ts',
    '!src/test-{setup,runs}.ts',
    '!src/**/ui/**',
    '!src/features/game/{components/render/draw,components/render/scenery/background,features/enemies/ui/slimes,features/gems/ui/gems}.ts',
  ],
  reporters: ['clear-text', 'progress', 'html'],
  htmlReporter: { fileName: '../../reports/mutation/hopper/index.html' },
  tempDirName: '../../tmp/stryker/hopper',
  incremental: true,
  incrementalFile: '../../reports/mutation/hopper/stryker-incremental.json',
  thresholds: { high: 80, low: 60, break: null },
  dryRunTimeoutMinutes: 30,
  timeoutMS: 60000,
};
