import type { RequestHandler, Response } from 'express';
import type { TokenService } from '../auth/tokens.js';
import type { Session, SessionStore } from './session-store.js';

/** What a route can read from `res.locals` once the guard has let the request through. */
export type SessionLocals = { session: Session };

/** Lets a request through only with a genuine token whose session is still active. */
export function createRequireSession(
  tokens: TokenService,
  sessions: SessionStore,
): RequestHandler<object, unknown, unknown, object, SessionLocals> {
  const refuse = (res: Response, status: number, error: string) => {
    res.status(status).json({ error });
  };

  return async (req, res, next) => {
    const token = /^DPoP (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    const claims = token && (await tokens.verify(token).catch(() => null));
    if (!claims) return refuse(res, 401, 'invalid_token');

    let session: Session | null;
    try {
      session = await sessions.find(claims.sid);
      if (session?.status === 'active') await sessions.touch(claims.sid);
    } catch {
      // Without Redis we cannot tell whether the session was revoked, so block.
      return refuse(res, 503, 'service_unavailable');
    }

    if (!session) return refuse(res, 401, 'invalid_token');
    if (session.status === 'stepup') return refuse(res, 401, 'step_up_required');
    if (session.status !== 'active') return refuse(res, 401, 'session_revoked');

    res.locals.session = session;
    next();
  };
}
