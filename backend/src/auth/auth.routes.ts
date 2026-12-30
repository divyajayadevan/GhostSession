import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { db } from '../db/client.js';
import { createRequireSession } from '../sessions/require-session.js';
import type { Session, SessionStore } from '../sessions/session-store.js';
import { ACCESS_TOKEN_SECONDS, type TokenService } from './tokens.js';

const BCRYPT_ROUNDS = 12;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;

function readCredentials(body: unknown): { email: string; password: string } | null {
  const { email, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || typeof password !== 'string') return null;

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || cleanEmail.length > MAX_EMAIL_LENGTH) return null;
  if (!password || password.length > MAX_PASSWORD_LENGTH) return null;
  return { email: cleanEmail, password };
}

export function createAuthRoutes(tokens: TokenService, sessions: SessionStore): Router {
  const routes = Router();
  const unusedHash = bcrypt.hash(randomUUID(), BCRYPT_ROUNDS);

  routes.post('/login', async (req, res) => {
    const credentials = readCredentials(req.body);
    if (!credentials) {
      res.status(400).json({ error: 'invalid_request' });
      return;
    }

    const user = await db.user.findUnique({ where: { email: credentials.email } });
    // Always compare against some hash. Skipping it for unknown emails would make those
    // replies faster and reveal which emails have accounts.
    const passwordHash = user?.passwordHash ?? (await unusedHash);
    const passwordMatches = await bcrypt.compare(credentials.password, passwordHash);
    // Admins sign in through their own route, never through the bank.
    if (!user || !passwordMatches || user.role !== 'user') {
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    let session: Session;
    try {
      session = await sessions.create({ userId: user.id, ip: req.ip ?? '' });
    } catch {
      res.status(503).json({ error: 'service_unavailable' });
      return;
    }

    const accessToken = await tokens.issue({ userId: user.id, sid: session.sid });
    res.set('Cache-Control', 'no-store').json({
      accessToken,
      expiresIn: ACCESS_TOKEN_SECONDS,
      user: { id: user.id, name: user.name, email: user.email },
    });
  });

  routes.post('/logout', createRequireSession(tokens, sessions), async (_req, res) => {
    try {
      await sessions.revoke(res.locals.session);
    } catch {
      res.status(503).json({ error: 'service_unavailable' });
      return;
    }
    res.status(204).end();
  });

  return routes;
}
