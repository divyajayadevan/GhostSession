import express, { type Express } from 'express';
import { healthRoutes } from './health/health.routes.js';

// Separate from index.ts so tests can use the app without opening a port.
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRoutes);
  return app;
}
