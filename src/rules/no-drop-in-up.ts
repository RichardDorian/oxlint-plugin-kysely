import { defineRule } from '@oxlint/plugins';
import type { ESTree } from '@oxlint/plugins';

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
  return (
    parent.type === 'VariableDeclarator' &&
    parent.id.type === 'Identifier' &&
    parent.id.name === 'up'
  );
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
 * Walks down a call/member chain (e.g. `db.schema.alterTable('t').dropColumn('c')`)
 * looking for a `.schema` access. This is deliberately structural rather than
 * identity-based: it doesn't check *whose* `db` this is, so it also catches
 * drops reached through a shadowed or reassigned variable of a different
 * declared type — the tradeoff is it can't tell a genuine Kysely schema
 * builder apart from an unrelated object that happens to expose the same
 * `.schema.dropX()` shape (in practice, vanishingly rare).
 */
function chainAccessesSchema(node: ESTree.Node): boolean {
  let current = node;

  while (true) {
    if (current.type === 'MemberExpression') {
      if (
        !current.computed &&
        current.property.type === 'Identifier' &&
        current.property.name === 'schema'
      ) {
        return true;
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
    return false;
  }
}

export default defineRule({
  meta: {
    type: 'problem',
    docs: {
      description:
        "Disallow calling schema-dropping methods (dropTable, dropColumn, dropType, ...) inside a migration's `up` function.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type !== 'MemberExpression' ||
          node.callee.computed ||
          node.callee.property.type !== 'Identifier'
        ) {
          return;
        }

        const methodName = node.callee.property.name;
        if (!DROP_METHOD_RE.test(methodName)) return;

        if (!findEnclosingUpFunction(node)) return;
        if (!chainAccessesSchema(node.callee.object)) return;

        context.report({
          node,
          message: `Don't call \`${methodName}\` in a migration's \`up\` function — dropping schema here isn't reversible from \`down\`. Move the drop to \`down\`, or a later migration.`,
        });
      },
    };
  },
});
