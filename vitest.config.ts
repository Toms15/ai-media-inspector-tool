import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only our packages: the plugin submodule has test files of its own.
    include: ['packages/*/test/**/*.test.ts'],
    // The tests of the command start many processes at once: on CI's few cores, 5 seconds can pass without a fault.
    testTimeout: 20_000,
  },
});
