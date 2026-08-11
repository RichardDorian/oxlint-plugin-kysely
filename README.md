# oxlint-plugin-kysely

📜 Kysely rules for [oxlint](https://oxc.rs/docs/guide/usage/linter)

## Installation

```sh
npm add -D oxlint-plugin-kysely
```

## Usage

Register the plugin and enable the rules you want in your oxlint config.

```ts
// oxlint.config.ts
import { defineConfig } from 'oxlint';

export default defineConfig({
  jsPlugins: ['oxlint-plugin-kysely'],
  rules: {
    'kysely/no-drop-in-up': 'error',
  },
});
```

Or, in `.oxlintrc.json`:

```jsonc
{
  "jsPlugins": ["oxlint-plugin-kysely"],
  "rules": {
    "kysely/no-drop-in-up": "error",
  },
}
```

## Rules

| Rule                                                    | Description                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| [`kysely/no-drop-in-up`](./docs/rules/no-drop-in-up.md) | Disallow schema-dropping calls inside a migration's `up` function. |
