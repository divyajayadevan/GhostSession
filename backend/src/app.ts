import express, { type Express } from 'express';

// Separate from index.ts so tests can use the app without opening a port.
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
