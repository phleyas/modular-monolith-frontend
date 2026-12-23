import { existsSync, readdirSync } from 'node:fs';
import baseConfig from '../../eslint.config.mjs';

const SRC = `${import.meta.dirname}/src`;
const subs = dir =>
  existsSync(`${dir}/features`) ? readdirSync(`${dir}/features`).map(name => `${dir}/features/${name}`) : [];
const tree = dir => [dir, ...subs(dir).flatMap(tree)];
const all = [`${SRC}/features/menu`, `${SRC}/shared`].flatMap(tree);

// a feature may import its own sub-features, never its siblings; data never imports ui
const zones = all.flatMap(dir => [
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
    except: ['./features'],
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
]);

export default [
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    settings: { 'import/resolver': { node: { extensions: ['.ts', '.tsx'] } } },
    rules: { 'import/no-restricted-paths': ['error', { zones }], 'import/no-duplicates': 'error' },
  },
];
