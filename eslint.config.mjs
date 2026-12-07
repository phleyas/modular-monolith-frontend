import sonarjs from 'eslint-plugin-sonarjs';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist', 'libs/open-api/**', 'apps/*/android/**'] },
  ...tseslint.configs.recommended.map(cfg => ({ files: ['**/*.ts'], ...cfg })),
  { files: ['**/*.ts'], ...sonarjs.configs.recommended },
  // it.effect tests aren't recognised as tests by sonarjs
  { files: ['**/*.test.ts'], rules: { 'sonarjs/no-empty-test-file': 'off' } },
];
