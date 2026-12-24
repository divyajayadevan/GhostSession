import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'securebank-api', environment: 'node', include: ['src/**/*.test.ts'] },
});
