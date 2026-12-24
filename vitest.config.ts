import { defineConfig } from 'vitest/config';

// Each package and app owns its test settings, so changing one cannot affect another.
export default defineConfig({
  test: {
    projects: ['packages/*/vitest.config.ts', 'apps/*/vitest.config.ts'],
  },
});
