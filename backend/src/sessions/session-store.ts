import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';

const SESSION_SECONDS = 24 * 60 * 60;

// A plain HSET would bring an expired session back as a broken record that never expires.
const UPDATE_IF_EXISTS = `
  if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
  redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
  return 1
`;

export type SessionStatus = 'active' | 'stepup' | 'revoked';

export interface Session {
  sid: string;
  userId: string;
  ip: string;
  status: SessionStatus;
  riskScore: number;
  createdAt: Date;
  lastSeen: Date;
}

export interface SessionStore {
  create(details: { userId: string; ip: string }): Promise<Session>;
  find(sid: string): Promise<Session | null>;
  touch(sid: string): Promise<void>;
  revoke(session: Pick<Session, 'sid' | 'userId'>): Promise<void>;
}

const sessionKey = (sid: string) => `session:${sid}`;
const userKey = (userId: string) => `user:${userId}:sessions`;

export function createSessionStore(redis: Redis): SessionStore {
  const update = (sid: string, field: string, value: string) =>
    redis.eval(UPDATE_IF_EXISTS, 1, sessionKey(sid), field, value);

  return {
    async create({ userId, ip }) {
      const now = new Date();
      const session: Session = {
        sid: randomUUID(),
        userId,
        ip,
        status: 'active',
        riskScore: 0,
        createdAt: now,
        lastSeen: now,
      };

      const results = await redis
        .multi()
        .hset(sessionKey(session.sid), {
          userId,
          ip,
          status: session.status,
          riskScore: session.riskScore,
          createdAt: now.toISOString(),
          lastSeen: now.toISOString(),
        })
        .expire(sessionKey(session.sid), SESSION_SECONDS)
        .sadd(userKey(userId), session.sid)
        .exec();
      const failure = results?.find(([error]) => error)?.[0];
      if (!results || failure) throw failure ?? new Error('Could not save the session');

      return session;
    },

    async find(sid) {
      const data = await redis.hgetall(sessionKey(sid));
      if (!data.userId) return null;

      return {
        sid,
        userId: data.userId,
        ip: data.ip ?? '',
        status: data.status as SessionStatus,
        riskScore: Number(data.riskScore),
        createdAt: new Date(data.createdAt ?? 0),
        lastSeen: new Date(data.lastSeen ?? 0),
      };
    },

    async touch(sid) {
      await update(sid, 'lastSeen', new Date().toISOString());
    },

    // The record stays until it expires, so later requests are told it was revoked.
    async revoke({ sid, userId }) {
      await update(sid, 'status', 'revoked');
      await redis.srem(userKey(userId), sid);
    },
  };
}
