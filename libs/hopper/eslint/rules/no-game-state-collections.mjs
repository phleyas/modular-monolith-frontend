const FIELDS = new Set([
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

const typeName = type => type?.aliasSymbol?.escapedName ?? type?.getSymbol?.()?.escapedName;

const isGameStateType = type => {
  if (!type) return false;
  if (typeName(type) === 'GameState') return true;
  if (type.isUnion?.()) return type.types.some(isGameStateType);
  if (type.isIntersection?.()) return type.types.some(isGameStateType);
  const alias = type.aliasSymbol?.escapedName;
  if (alias === 'Partial' || alias === 'Readonly')
    return (type.typeArguments ?? type.aliasTypeArguments ?? []).some(isGameStateType);
  return false;
};

const propertyName = node => {
  if (!node) return undefined;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return undefined;
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'GameState membership must come from entities and component queries.' },
    schema: [],
    messages: {
      collection: 'GameState has no {{name}} collection; query entities by component instead.',
    },
  },
  create(context) {
    const services = context.sourceCode.parserServices;
    const checker = services?.program?.getTypeChecker?.();

    const gameStateObject = node => {
      if (!checker || !services?.esTreeNodeToTSNodeMap) return false;
      try {
        return isGameStateType(checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node)));
      } catch {
        return false;
      }
    };

    const report = (node, name) => {
      if (!FIELDS.has(name)) return;
      context.report({ node, messageId: 'collection', data: { name } });
    };

    return {
      MemberExpression(node) {
        if (node.computed && node.property.type !== 'Literal') return;
        const name = propertyName(node.property);
        if (!FIELDS.has(name) || !gameStateObject(node.object)) return;
        report(node, name);
      },
      TSIndexedAccessType(node) {
        const name = node.indexType?.type === 'TSLiteralType' ? propertyName(node.indexType.literal) : undefined;
        if (!FIELDS.has(name)) return;
        if (node.objectType.type === 'TSTypeReference' && node.objectType.typeName?.name === 'GameState')
          report(node, name);
      },
    };
  },
};
