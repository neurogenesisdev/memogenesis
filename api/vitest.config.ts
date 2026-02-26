import { defineConfig } from 'vitest/config';
import { defineWorkersProject } from '@cloudflare/vitest-pool-workers/config';

export default defineConfig({
  test: {
    globals: true,
    testTimeout: 10_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/types/**'],
    },
    projects: [
      // Unit tests — Node.js pool (50 files, fast, no workerd TCP overhead)
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['test/unit/**/*.test.ts'],
        },
      },
      // Integration tests — Workers pool (8 files, needs workerd runtime)
      defineWorkersProject({
        test: {
          name: 'integration',
          globals: true,
          testTimeout: 10_000,
          include: ['test/integration/**/*.test.ts'],
          poolOptions: {
            workers: {
              miniflare: {
                compatibilityDate: '2026-01-26',
              },
              wrangler: { configPath: './wrangler.jsonc' },
            },
          },
        },
      }),
    ],
  },
});
