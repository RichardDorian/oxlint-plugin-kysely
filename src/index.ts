import { definePlugin } from '@oxlint/plugins';

import * as rules from './rules/index.js';

export default definePlugin({
  meta: {
    name: 'kysely',
  },
  rules,
});
