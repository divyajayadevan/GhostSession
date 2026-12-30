import { generateKeyPairSync, randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { createTokenService } from '../auth/tokens.js';
import { createRedis } from './redis.js';
import { createRequireSession } from './require-session.js';
import { createSessionStore, type Session, type SessionStore } from './session-store.js';

const key = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();
const tokens = createTokenService(key, 'ghostsession');
const redis = createRedis(process.env.REDIS_URL!);
const sessions = createSessionStore(redis);

const appWith = (store: SessionStore) =>
  express().get('/protected', createRequireSession(tokens, store), (_req, res) => {
    res.json({ userId: res.locals.session.userId });
  });
const open = (authorization: string, store = sessions) =>
  request(appWith(store)).get('/protected').set('Authorization', authorization);

let session: Session;
let authorization: string;

beforeEach(async () => {
  session = await sessions.create({ userId: randomUUID(), ip: '127.0.0.1' });
  authorization = `DPoP ${await tokens.issue(session)}`;
});

afterAll(() => redis.quit());

it('saves a session for 24 hours and lists it under the user', async () => {
  expect(await sessions.find(session.sid)).toEqual(session);
  expect(await redis.ttl(`session:${session.sid}`)).toBeGreaterThan(24 * 60 * 60 - 10);
  expect(await redis.smembers(`user:${session.userId}:sessions`)).toEqual([session.sid]);
});

it('lets an active session through and updates when it was last seen', async () => {
  const response = await open(authorization);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ userId: session.userId });
  const lastSeen = (await sessions.find(session.sid))!.lastSeen;
  expect(lastSeen.getTime()).toBeGreaterThan(session.lastSeen.getTime());
});

it('blocks a revoked session even though its token has not expired', async () => {
  expect((await open(authorization)).status).toBe(200);

  await sessions.revoke(session);

  const response = await open(authorization);
  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: 'session_revoked' });
  expect(await redis.smembers(`user:${session.userId}:sessions`)).toEqual([]);
});

it('revokes only the chosen session', async () => {
  const other = await sessions.create({ userId: session.userId, ip: '127.0.0.1' });

  await sessions.revoke(session);

  expect((await open(`DPoP ${await tokens.issue(other)}`)).status).toBe(200);
});

it('blocks a session that is waiting for the password again', async () => {
  await redis.hset(`session:${session.sid}`, 'status', 'stepup');

  const response = await open(authorization);
  expect([response.status, response.body]).toEqual([401, { error: 'step_up_required' }]);
});

it('does not bring an expired session back', async () => {
  await redis.del(`session:${session.sid}`);

  await sessions.touch(session.sid);
  await sessions.revoke(session);

  expect(await redis.exists(`session:${session.sid}`)).toBe(0);
  const response = await open(authorization);
  expect([response.status, response.body]).toEqual([401, { error: 'invalid_token' }]);
});

it.each(['', 'DPoP', 'DPoP not-a-token', 'Basic abc'])(
  'rejects the header "%s"',
  async (header) => {
    const response = await open(header);
    expect([response.status, response.body]).toEqual([401, { error: 'invalid_token' }]);
  },
);

it('blocks requests when Redis is down', async () => {
  // Nothing listens on port 1.
  const deadRedis = createRedis('redis://127.0.0.1:1');
  try {
    const response = await open(authorization, createSessionStore(deadRedis));
    expect([response.status, response.body]).toEqual([503, { error: 'service_unavailable' }]);
  } finally {
    deadRedis.disconnect();
  }
});
