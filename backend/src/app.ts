import express, { type ErrorRequestHandler, type Express } from 'express';
import { createAuthRoutes } from './auth/auth.routes.js';
import type { TokenService } from './auth/tokens.js';
import type { SessionStore } from './sessions/session-store.js';

export interface AppServices {
  tokens: TokenService;
  sessions: SessionStore;
}

// Express's own error page can show internal details, so always reply with plain JSON.
const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  // The JSON parser marks bad input with a 4xx status.
  if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: 'invalid_request' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'internal_error' });
};

// Separate from index.ts so tests can use the app without opening a port.
export function createApp({ tokens, sessions }: AppServices): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/auth', createAuthRoutes(tokens, sessions));

  app.use(handleError);
  return app;
}
