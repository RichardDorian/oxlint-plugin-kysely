# `kysely/no-drop-in-up`

Disallow schema-dropping calls inside a migration's `up` function.

## Rule details

Kysely migrations expose an `up` function (applied when migrating forward) and a `down` function (applied when rolling back). Dropping a table, column, index, type, etc. in `up` destroys data with no way back. If `up` ever needs to be rolled back, or re-run against a database that already dropped that object, there's nothing left for `down` to restore. This rule flags any `drop*` schema builder call (`dropTable`, `dropColumn`, `dropIndex`, `dropType`, `dropSchema`, `dropConstraint`, ...) reached through a `.schema` access, as long as it's written inside a function named `up`.

👎 Examples of **incorrect** code for this rule:

```ts
import { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('users').execute();
}
```

```ts
import { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('users').dropColumn('email').execute();
}
```

👍 Examples of **correct** code for this rule:

```ts
import { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.createTable('users').addColumn('id', 'integer').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('users').execute();
}
```
