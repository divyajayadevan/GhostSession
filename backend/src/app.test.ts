import request from 'supertest';
import { expect, it } from 'vitest';
import { createApp, type AppServices } from './app.js';

// These routes never reach the login services.
const app = createApp({} as AppServices);

it('GET /health returns ok', async () => {
  const response = await request(app).get('/health');

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: 'ok' });
});

it('rejects broken JSON without showing internal details', async () => {
  const response = await request(app)
    .post('/health')
    .set('Content-Type', 'application/json')
    .send('{"email":');

  expect([response.status, response.body]).toEqual([400, { error: 'invalid_request' }]);
});
