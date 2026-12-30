import { generateKeyPairSync, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { db } from '../db/client.js';
import { createRedis } from '../sessions/redis.js';
import { createSessionStore } from '../sessions/session-store.js';
import { createTokenService } from './tokens.js';

const key = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();
const tokens = createTokenService(key, 'ghostsession');
const redis = createRedis(process.env.REDIS_URL!);
const sessions = createSessionStore(redis);
const app = createApp({ tokens, sessions });

const password = 'correct horse battery';
const customer = { email: `asha-${randomUUID()}@test.local`, name: 'Asha' };
const admin = { email: `admin-${randomUUID()}@test.local`, name: 'Admin', role: 'admin' as const };

const login = (body: object, target = app) => request(target).post('/auth/login').send(body);
const logout = (token: string) =>
  request(app).post('/auth/logout').set('Authorization', `DPoP ${token}`);
const loginToken = async () =>
  (await login({ email: customer.email, password })).body.accessToken as string;

beforeAll(async () => {
  // Few rounds keep the tests fast. Real passwords use 12.
  const passwordHash = await bcrypt.hash(password, 4);
  await db.user.createMany({
    data: [
      { ...customer, passwordHash },
      { ...admin, passwordHash },
    ],
  });
});

afterAll(async () => {
  await redis.quit();
  await db.$disconnect();
});

it('logs in with the right password and starts a session', async () => {
  const response = await login({ email: customer.email, password });

  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.body).toEqual({
    accessToken: expect.any(String),
    expiresIn: 600,
    user: { id: expect.any(String), ...customer },
  });
  const { sid, userId } = await tokens.verify(response.body.accessToken);
  expect(userId).toBe(response.body.user.id);
  expect(await sessions.find(sid)).toMatchObject({ userId, status: 'active' });
});

it('ignores capital letters and spaces around the email', async () => {
  const response = await login({ email: ` ${customer.email.toUpperCase()} `, password });
  expect(response.status).toBe(200);
});

it.each([
  ['a wrong password', { email: customer.email, password: 'wrong' }],
  ['an unknown email', { email: 'nobody@test.local', password }],
  ['an admin account', { email: admin.email, password }],
])('gives the same reply for %s', async (_case, body) => {
  const response = await login(body);
  expect([response.status, response.body]).toEqual([401, { error: 'invalid_credentials' }]);
});

it.each([
  {},
  { email: customer.email },
  { email: '', password },
  { email: customer.email, password: 12345 },
  { email: { contains: '@' }, password },
  { email: customer.email, password: 'x'.repeat(129) },
])('rejects incomplete or badly formed details: %j', async (body) => {
  const response = await login(body);
  expect([response.status, response.body]).toEqual([400, { error: 'invalid_request' }]);
});

it('stops the token working straight after logout', async () => {
  const token = await loginToken();

  expect((await logout(token)).status).toBe(204);

  const response = await logout(token);
  expect([response.status, response.body]).toEqual([401, { error: 'session_revoked' }]);
});

it('keeps other logins of the same user working after logout', async () => {
  const [laptop, phone] = [await loginToken(), await loginToken()];

  await logout(laptop);

  const { sid } = await tokens.verify(phone);
  expect((await sessions.find(sid))?.status).toBe('active');
});

it('rejects logout without a valid token', async () => {
  const response = await logout('fake');
  expect([response.status, response.body]).toEqual([401, { error: 'invalid_token' }]);
});

it('refuses login when Redis is down', async () => {
  // Nothing listens on port 1.
  const deadRedis = createRedis('redis://127.0.0.1:1');
  try {
    const target = createApp({ tokens, sessions: createSessionStore(deadRedis) });
    const response = await login({ email: customer.email, password }, target);
    expect([response.status, response.body]).toEqual([503, { error: 'service_unavailable' }]);
  } finally {
    deadRedis.disconnect();
  }
});

it('hides the details of unexpected errors', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const issue = () => Promise.reject(new Error('secret detail'));
  const target = createApp({ tokens: { ...tokens, issue }, sessions });

  const response = await login({ email: customer.email, password }, target);

  expect([response.status, response.body]).toEqual([500, { error: 'internal_error' }]);
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});
