import gameStateShape from './rules/game-state-shape.mjs';
import noGameStateCollections from './rules/no-game-state-collections.mjs';
import componentQueries from './rules/component-queries.mjs';
import systemsByComponent from './rules/systems-by-component.mjs';

export default {
  meta: { name: 'hopper', version: '1.0.0' },
  rules: {
    'game-state-shape': gameStateShape,
    'no-game-state-collections': noGameStateCollections,
    'component-queries': componentQueries,
    'systems-by-component': systemsByComponent,
  },
};
