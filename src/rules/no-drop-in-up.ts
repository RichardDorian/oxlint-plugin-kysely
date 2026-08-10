import { defineRule } from '@oxlint/plugins';
import type { Context, ESTree } from '@oxlint/plugins';

/**
 * Kysely's schema-dropping methods all follow the `drop<Thing>` naming
 * convention: dropTable, dropIndex, dropSchema, dropType, dropColumn,
 * dropConstraint, dropPrimaryKey, dropNotNull, dropUnique, ...
 */
const DROP_METHOD_RE = /^drop[A-Z]/;

type FunctionLike = ESTree.Function | ESTree.ArrowFunctionExpression;

function isFunctionLike(node: ESTree.Node): node is FunctionLike {
  return (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression'
  );
}

/**
 * A function counts as a migration's `up` if it's declared/assigned as `up`:
 *   export async function up(db) {}
 *   export const up = async (db) => {}
 */
function isUpFunction(node: FunctionLike): boolean {
  if (node.type === 'FunctionDeclaration' && node.id?.name === 'up') return true;

  const parent = node.parent;
  return parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier' && parent.id.name === 'up';
}

function findEnclosingUpFunction(node: ESTree.Node): FunctionLike | null {
  let current = node.parent;
  while (current) {
    if (isFunctionLike(current) && isUpFunction(current)) return current;
    current = current.parent;
  }
  return null;
}

/**
 * There's no type checker available to JS plugins (oxlint's `parserServices`
 * is intentionally empty), so "type aware" here means: read the parameter's
 * declared TS type annotation when present, and only fall back to the `db`
 * naming convention when it's missing (untyped JS, or an inferred type).
 */
function isKyselyParameter(param: FunctionLike['params'][number]): boolean {
  if (param.type !== 'Identifier') return false;

  const annotation = param.typeAnnotation?.typeAnnotation;
  if (!annotation) return param.name === 'db';

  return annotation.type === 'TSTypeReference' && annotation.typeName.type === 'Identifier' && annotation.typeName.name === 'Kysely';
}

interface ChainInfo {
  root: ESTree.Node | null;
  hasSchema: boolean;
}

/**
 * Walks down a call/member chain (e.g. `db.schema.alterTable('t').dropColumn('c')`)
 * to find its root identifier, noting whether a `.schema` access was seen along the way.
 */
function walkChain(node: ESTree.Expression): ChainInfo {
  let current: ESTree.Node = node;
  let hasSchema = false;

  while (true) {
    if (current.type === 'MemberExpression') {
      if (!current.computed && current.property.type === 'Identifier' && current.property.name === 'schema') {
        hasSchema = true;
      }
      current = current.object;
      continue;
    }
    if (current.type === 'CallExpression') {
      current = current.callee;
      continue;
    }
    if (current.type === 'ChainExpression') {
      current = current.expression;
      continue;
    }
    if (current.type === 'ParenthesizedExpression' || current.type === 'TSNonNullExpression') {
      current = current.expression;
      continue;
    }
    break;
  }

  return current.type === 'Identifier' ? { root: current, hasSchema } : { root: null, hasSchema };
}

/**
 * Confirms `identifier` actually resolves (through scope analysis, not just
 * name matching) to the `up` function's own parameter, so a shadowing local
 * variable named `db` can't trigger a false positive.
 */
function resolvesToParam(context: Context, identifier: ESTree.Node, param: ESTree.Node): boolean {
  let scope = context.sourceCode.getScope(identifier);
  while (scope) {
    const reference = scope.references.find((candidate) => candidate.identifier === identifier);
    if (reference) {
      return reference.resolved?.defs.some((def) => def.type === 'Parameter' && def.name === param) ?? false;
    }
    scope = scope.upper as typeof scope;
  }
  return false;
}

export default defineRule({
  meta: {
    type: 'problem',
    docs: {
      description: "Disallow calling schema-dropping methods (dropTable, dropColumn, dropType, ...) inside a migration's `up` function.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (node.callee.type !== 'MemberExpression' || node.callee.computed || node.callee.property.type !== 'Identifier') {
          return;
        }

        const methodName = node.callee.property.name;
        if (!DROP_METHOD_RE.test(methodName)) return;

        const upFunction = findEnclosingUpFunction(node);
        if (!upFunction) return;

        const [param] = upFunction.params;
        if (!param || !isKyselyParameter(param)) return;

        const { root, hasSchema } = walkChain(node.callee.object);
        if (!root || !hasSchema) return;

        if (!resolvesToParam(context, root, param)) return;

        context.report({
          node,
          message: `Don't call \`${methodName}\` in a migration's \`up\` function — dropping schema here isn't reversible from \`down\`. Move the drop to \`down\`, or a later migration.`,
        });
      },
    };
  },
});
