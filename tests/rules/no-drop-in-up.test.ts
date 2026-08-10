import { RuleTester } from 'oxlint/plugins-dev';
import { describe, it } from 'vitest';

import rule from '../../src/rules/no-drop-in-up.js';

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: 'ts' } },
});

ruleTester.run('no-drop-in-up', rule, {
  valid: [
    `
      import { Kysely } from 'kysely';

      export async function up(db: Kysely<any>): Promise<void> {
        await db.schema.createTable('users').addColumn('id', 'integer').execute();
      }

      export async function down(db: Kysely<any>): Promise<void> {
        await db.schema.dropTable('users').execute();
      }
    `,
    `
      import { Kysely } from 'kysely';

      export const up = async (db: Kysely<any>): Promise<void> => {
        await db.schema.createTable('users').addColumn('id', 'integer').execute();
      };

      export const down = async (db: Kysely<any>): Promise<void> => {
        await db.schema.alterTable('users').dropColumn('id').execute();
      };
    `,
    `
      import { Kysely } from 'kysely';

      export const migrate = async (db: Kysely<any>): Promise<void> => {
        await db.schema.dropTable('users').execute();
      };
    `,
    `
      import { Kysely } from 'kysely';

      interface Logger {
        schema: { dropTable(name: string): { execute(): Promise<void> } };
      }

      export async function up(db: Kysely<any>): Promise<void> {
        function helper(db: Logger) {
          return db.schema.dropTable('shadowed').execute();
        }
        await helper({} as Logger);
      }
    `,
    `
      export async function up(logger): Promise<void> {
        await logger.schema.dropTable('users').execute();
      }
    `,
  ],
  invalid: [
    {
      name: 'dropTable directly on db.schema',
      code: `
        import { Kysely } from 'kysely';

        export async function up(db: Kysely<any>): Promise<void> {
          await db.schema.dropTable('users').execute();
        }
      `,
      errors: [{ message: /dropTable/ }],
    },
    {
      name: 'dropColumn via an alterTable chain',
      code: `
        import { Kysely } from 'kysely';

        export const up = async (db: Kysely<any>): Promise<void> => {
          await db.schema.alterTable('users').dropColumn('email').execute();
        };
      `,
      errors: [{ message: /dropColumn/ }],
    },
    {
      name: 'drop nested inside a callback within up',
      code: `
        import { Kysely } from 'kysely';

        const tables = ['a', 'b'];

        export async function up(db: Kysely<any>): Promise<void> {
          await Promise.all(
            tables.map(async (t) => {
              await db.schema.dropTable(t).execute();
            }),
          );
        }
      `,
      errors: [{ message: /dropTable/ }],
    },
    {
      name: 'untyped db parameter falls back to the `db` naming convention',
      code: `
        export async function up(db): Promise<void> {
          await db.schema.dropIndex('idx_users_email').execute();
        }
      `,
      errors: [{ message: /dropIndex/ }],
    },
    {
      name: 'multiple drops in the same up are all reported',
      code: `
        import { Kysely } from 'kysely';

        export async function up(db: Kysely<any>): Promise<void> {
          await db.schema.dropTable('users').execute();
          await db.schema.dropType('user_role').execute();
        }
      `,
      errors: [{ message: /dropTable/ }, { message: /dropType/ }],
    },
  ],
});
