import { expect, it } from 'vitest';
import { PACKAGE_NAME } from './index.js';

it('exposes the package entry point', () => {
  expect(PACKAGE_NAME).toBe('@ghostsession/ghost-client');
});
