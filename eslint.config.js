import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', '**/coverage/', '**/playwright-report/', '**/generated/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  // Last, so it switches off rules that would conflict with Prettier.
  prettier,
);
