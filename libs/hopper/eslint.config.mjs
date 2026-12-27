import { existsSync, readdirSync } from 'node:fs';
import baseConfig from '../../eslint.config.mjs';
import hopper from './eslint/plugin.mjs';

const SRC = `${import.meta.dirname}/src`;
const subs = dir =>
  existsSync(`${dir}/features`) ? readdirSync(`${dir}/features`).map(name => `${dir}/features/${name}`) : [];
const tree = dir => [dir, ...subs(dir).flatMap(tree)];
const top = [`${SRC}/features/menu`, `${SRC}/features/editor`, `${SRC}/features/game`];
const all = [...top, `${SRC}/shared`].flatMap(tree);
const COMPONENTS = `${SRC}/features/game/components`;
const RENDER = `${COMPONENTS}/render`;
const componentDirs = existsSync(COMPONENTS)
  ? readdirSync(COMPONENTS)
      .filter(name => !name.endsWith('.ts'))
      .map(name => `${COMPONENTS}/${name}`)
  : [];
const uiDirs = all.filter(dir => existsSync(`${dir}/ui`)).map(dir => `${dir}/ui`);

const zones = [
  ...top.flatMap(child =>
    top
      .filter(other => other !== child)
      .map(other => ({ target: child, from: other, message: 'features must not import sibling features.' }))
  ),
  ...all.flatMap(dir => [
    ...subs(dir).flatMap(child =>
      subs(child).flatMap(grandchild =>
        [`${dir}/*.{ts,tsx}`, `${dir}/data`, `${dir}/ui`].map(target => ({
          target,
          from: grandchild,
          message: 'features may import direct children only; re-export from the child.',
        }))
      )
    ),
    ...subs(dir).map(child => ({
      target: child,
      from: dir,
      except: ['./features', './data'],
      message: 'features must not import their parent.',
    })),
    ...subs(dir).flatMap(child =>
      subs(dir)
        .filter(other => other !== child)
        .map(other => ({ target: child, from: other, message: 'features must not import sibling features.' }))
    ),
    ...(existsSync(`${dir}/data`)
      ? all
          .filter(other => existsSync(`${other}/ui`))
          .map(other => ({
            target: `${dir}/data`,
            from: `${other}/ui`,
            message: 'data must not import from any ui folder.',
          }))
      : []),
  ]),
  ...[`${COMPONENTS}/*.{ts,tsx}`, ...componentDirs.filter(dir => dir !== RENDER)].flatMap(dir => [
    ...uiDirs.map(from => ({
      target: dir,
      from,
      message: 'components must not import from any ui folder.',
    })),
    ...subs(`${SRC}/features/game`).map(from => ({
      target: dir,
      from,
      message: 'components must not import presentation features.',
    })),
  ]),
  ...[COMPONENTS, ...componentDirs].map(dir => ({
    target: dir,
    from: `${SRC}/features/game/sim`,
    message: 'components must not import the sim scheduler.',
  })),
];

export default [
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    settings: { 'import-x/resolver': { node: { extensions: ['.ts', '.tsx'] } } },
    rules: { 'import-x/no-restricted-paths': ['error', { zones }], 'import-x/no-duplicates': 'error' },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { hopper },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      'hopper/game-state-shape': 'error',
      'hopper/no-game-state-collections': 'error',
      'hopper/component-queries': 'error',
      'hopper/systems-by-component': 'error',
    },
  },
];
