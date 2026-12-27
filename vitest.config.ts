import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // The ratchet in scripts/ci/check-coverage-ratchet.ts reads the summary.
      reporter: ['text-summary', 'json-summary'],
      include: ['src/lib/**/*.ts'],
    },
  },
});
