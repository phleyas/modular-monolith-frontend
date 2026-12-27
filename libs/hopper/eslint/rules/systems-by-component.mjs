import { existsSync, readdirSync } from 'node:fs';

const componentsDir = new URL('../../src/features/game/components', import.meta.url);

const componentNames = () => {
  if (!existsSync(componentsDir)) return new Set();
  return new Set(
    readdirSync(componentsDir)
      .filter(name => name !== 'index.ts' && name !== 'schema.ts')
      .map(name => name.replace(/\.ts$/, ''))
  );
};

const COMPONENTS = componentNames();

const exportedSystem = node => {
  if (node.type === 'FunctionDeclaration' && node.id?.name?.endsWith('System')) return node.id.name;
  if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier' && node.id.name.endsWith('System'))
    return node.id.name;
  return undefined;
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'A component and its system live together.' },
    schema: [],
    messages: {
      folder: 'Systems must live with their component in features/game/components/.',
      component: 'Component "{{name}}" is not registered.',
      split: 'Component definitions must live in features/game/components/.',
    },
  },
  create(context) {
    const filename = (context.filename ?? context.getFilename()).replaceAll('\\', '/');
    const marker = '/features/game/components/';
    const index = filename.indexOf(marker);
    const inComponents = index !== -1;
    const rest = inComponents ? filename.slice(index + marker.length) : '';
    const folder = rest.includes('/') ? rest.split('/')[0] : rest.replace(/\.ts$/, '');

    return {
      Program(node) {
        if (inComponents && folder && folder !== 'index' && folder !== 'schema' && !COMPONENTS.has(folder))
          context.report({ node, messageId: 'component', data: { name: folder } });
        if (filename.endsWith('/features/game/data/components.ts'))
          context.report({ node, messageId: 'split' });
      },
      FunctionDeclaration(node) {
        if (!exportedSystem(node)) return;
        if (!inComponents) context.report({ node, messageId: 'folder' });
      },
      VariableDeclarator(node) {
        if (!exportedSystem(node)) return;
        if (!inComponents) context.report({ node, messageId: 'folder' });
      },
    };
  },
};
