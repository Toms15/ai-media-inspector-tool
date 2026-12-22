import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only our packages: the plugin submodule has test files of its own.
    include: ['packages/*/test/**/*.test.ts'],
  },
});
