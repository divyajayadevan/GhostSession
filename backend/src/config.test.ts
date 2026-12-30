import { expect, it } from 'vitest';
import { loadConfig } from './config.js';

const env = {
  PORT: '4000',
  JWT_ISSUER: 'ghostsession',
  JWT_PRIVATE_KEY_PATH: './key.pem',
  REDIS_URL: 'redis://127.0.0.1:6379',
};

it('reads the settings', () => {
  expect(loadConfig(env)).toEqual({
    port: 4000,
    jwtIssuer: 'ghostsession',
    jwtPrivateKeyPath: './key.pem',
    redisUrl: 'redis://127.0.0.1:6379',
  });
});

it('names the setting that is missing', () => {
  expect(() => loadConfig({ ...env, JWT_ISSUER: '' })).toThrow('Set JWT_ISSUER in .env');
});

it('rejects an invalid port', () => {
  expect(() => loadConfig({ ...env, PORT: 'abc' })).toThrow('PORT in .env must be a number');
});
