const ALLOWED = new Set(['entities', 'components']);

const propertyName = node => {
  if (!node) return undefined;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return undefined;
};

const reportExtra = (context, node, name, kind) => {
  if (!name || ALLOWED.has(name)) return;
  context.report({
    node,
    messageId: 'extra',
    data: { name, kind },
  });
};

const checkTypeMembers = (context, node) => {
  for (const member of node.members ?? []) {
    if (member.type !== 'TSPropertySignature') continue;
    reportExtra(context, member, propertyName(member.key), 'type');
  }
};

const checkSchemaStruct = (context, node) => {
  const [shape] = node.arguments ?? [];
  if (!shape || shape.type !== 'ObjectExpression') return;
  for (const property of shape.properties) {
    if (property.type !== 'Property') continue;
    reportExtra(context, property, propertyName(property.key), 'schema');
  }
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'GameState may only declare entities and components.' },
    schema: [],
    messages: {
      extra: 'GameState {{kind}} may only declare entities and components; found {{name}}.',
      missing: 'GameState {{kind}} must declare {{name}}.',
    },
  },
  create(context) {
    const seen = { type: new Set(), schema: new Set() };

    const remember = (kind, names) => {
      for (const name of names) if (name) seen[kind].add(name);
    };

    return {
      TSTypeAliasDeclaration(node) {
        if (node.id.name !== 'GameState' || node.typeAnnotation.type !== 'TSTypeLiteral') return;
        const names = node.typeAnnotation.members
          .filter(member => member.type === 'TSPropertySignature')
          .map(member => propertyName(member.key));
        remember('type', names);
        checkTypeMembers(context, node.typeAnnotation);
        for (const name of ALLOWED)
          if (!names.includes(name)) context.report({ node, messageId: 'missing', data: { name, kind: 'type' } });
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'Identifier' || node.id.name !== 'GameState' || !node.init) return;
        const init = node.init;
        if (init.type !== 'CallExpression') return;
        const callee = init.callee;
        const isStruct =
          (callee.type === 'MemberExpression' &&
            callee.object.type === 'Identifier' &&
            callee.object.name === 'Schema' &&
            callee.property.type === 'Identifier' &&
            callee.property.name === 'Struct') ||
          (callee.type === 'Identifier' && callee.name === 'Struct');
        if (!isStruct) return;
        const shape = init.arguments[0];
        const names =
          shape?.type === 'ObjectExpression'
            ? shape.properties
                .filter(property => property.type === 'Property')
                .map(property => propertyName(property.key))
            : [];
        remember('schema', names);
        checkSchemaStruct(context, init);
        for (const name of ALLOWED)
          if (!names.includes(name)) context.report({ node, messageId: 'missing', data: { name, kind: 'schema' } });
      },
    };
  },
};
