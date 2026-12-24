import request from 'supertest';
import { expect, it } from 'vitest';
import { createApp } from '../app.js';

it('GET /health returns ok', async () => {
  const response = await request(createApp()).get('/health');

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: 'ok' });
});
