import { defineConfig } from 'vitest/config';

const isCi = Boolean(process.env.CI);

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    testTimeout: isCi ? 20_000 : 15_000,
    pool: 'forks',
    poolOptions: {
      forks: {
        maxForks: isCi ? 2 : 4,
        minForks: 1,
      },
    },
  },
});
