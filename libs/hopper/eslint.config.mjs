import baseConfig from '../../eslint.config.mjs';

const SRC = `${import.meta.dirname}/src`;
const FEATURES = ['controls', 'editor', 'enemies', 'game', 'gems', 'level', 'menu', 'player', 'scenery', 'shared'];
const ALLOWED = {
  shared: [],
  controls: ['shared'],
  enemies: ['shared'],
  gems: ['shared'],
  level: ['shared'],
  player: ['shared'],
  editor: ['level', 'shared'],
  scenery: ['shared'],
  game: ['controls', 'enemies', 'gems', 'level', 'player', 'scenery', 'shared'],
  menu: ['editor', 'game', 'level', 'shared'],
};
const zones = Object.entries(ALLOWED)
  .flatMap(([feature, allowed]) =>
    FEATURES.filter(other => other !== feature && !allowed.includes(other)).map(other => ({
      target: `${SRC}/${feature}`,
      from: `${SRC}/${other}`,
      message: `${feature} may only import from: ${allowed.join(', ') || 'nothing'}.`,
    }))
  )
  .concat(
    ['shared', 'level', 'player'].flatMap(feature =>
      ['shared', 'level', 'player'].map(other => ({
        target: `${SRC}/${feature}/data`,
        from: `${SRC}/${other}/ui`,
        message: `${feature}/data must not import from any ui folder.`,
      }))
    )
  );

export default [
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    settings: { 'import/resolver': { node: { extensions: ['.ts', '.tsx'] } } },
    rules: { 'import/no-restricted-paths': ['error', { zones }], 'import/no-duplicates': 'error' },
  },
];
