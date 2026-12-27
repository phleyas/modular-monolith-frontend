const COLLECTIONS = new Set([
  'player',
  'platforms',
  'enemies',
  'coins',
  'key',
  'cubes',
  'plates',
  'shelf',
  'holeIds',
  'portal',
  'session',
  'gate',
]);

const propertyName = node => {
  if (!node) return undefined;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return undefined;
};

const isStateObject = node => {
  if (!node) return false;
  if (node.type === 'Identifier') return node.name === 'state' || node.name === 'game';
  return node.type === 'MemberExpression' && propertyName(node.property) === 'state';
};

const walk = (node, visit) => {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value.type === 'string') walk(value, visit);
  }
};

const reads = (node, names) => {
  let found = false;
  walk(node, child => {
    if (child.type === 'MemberExpression' && names.has(propertyName(child.property))) found = true;
    if (child.type === 'Identifier' && names.has(child.name)) found = true;
  });
  return found;
};

const checkQueryBody = (context, node, body, name) => {
  if (!body) return;
  if (name !== 'matches' && !reads(body, new Set(['entities']))) context.report({ node, messageId: 'entities' });
  if (name !== 'membersOf' && !reads(body, new Set(['components', 'has', 'matches'])))
    context.report({ node, messageId: 'components' });
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Queries must select entities by components.' },
    schema: [],
    messages: {
      sources: 'Queries must not read named collections or sim.sources.',
      entities: 'Queries must scan GameState.entities.',
      components: 'Queries must match GameState.components.',
      spawn: 'Spawned entities must be registered on GameState.entities.',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename();
    const inWorld = filename.endsWith('/features/game/data/world.ts');
    const inSpawn = filename.endsWith('/features/game/data/spawn.ts');

    return {
      MemberExpression(node) {
        const name = propertyName(node.property);
        if (name === 'sources') context.report({ node, messageId: 'sources' });
        if (inWorld && isStateObject(node.object) && COLLECTIONS.has(name))
          context.report({ node, messageId: 'sources' });
      },
      FunctionDeclaration(node) {
        if (inWorld && ['membersOf', 'queryOf', 'all', 'matches'].includes(node.id?.name))
          checkQueryBody(context, node, node.body, node.id.name);
      },
      VariableDeclarator(node) {
        if (!inWorld || node.id.type !== 'Identifier') return;
        if (!['membersOf', 'queryOf', 'all', 'matches'].includes(node.id.name)) return;
        checkQueryBody(context, node, node.init?.body ?? node.init, node.id.name);
      },
      'FunctionDeclaration, FunctionExpression'(node) {
        if (!inSpawn) return;
        const name = node.id?.name;
        if (!name?.startsWith('spawn')) return;
        if (!reads(node.body, new Set(['entities', 'born']))) context.report({ node, messageId: 'spawn' });
      },
    };
  },
};
