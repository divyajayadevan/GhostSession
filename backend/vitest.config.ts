import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests delete data, so point everything at a separate database before any test code loads.
process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
const url = new URL(process.env.DATABASE_URL ?? '');
if (!url.pathname.endsWith('_test')) url.pathname += '_test';
process.env.DATABASE_URL = url.href;

export default defineConfig({
  test: {
    env: { DATABASE_URL: url.href },
    globalSetup: './src/db/test-setup.ts',
  },
});
