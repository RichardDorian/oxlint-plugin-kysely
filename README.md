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
  rules: {},
});
```

Or, in `.oxlintrc.json`:

```jsonc
{
  "jsPlugins": ["oxlint-plugin-kysely"],
  "rules": {},
}
```

## Rules

| Rule | Description |
| ---- | ----------- |
