import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'ghost-client', environment: 'node', include: ['src/**/*.test.ts'] },
});
