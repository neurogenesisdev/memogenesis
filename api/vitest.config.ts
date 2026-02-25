import { defineWorkersConfig } from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig({
  test: {
    globals: true,
    testTimeout: 10_000,
    poolOptions: {
      workers: {
        miniflare: {
          compatibilityDate: '2026-01-26',
        },
        wrangler: { configPath: './wrangler.jsonc' },
      },
    },
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/types/**'],
    },
  },
});
