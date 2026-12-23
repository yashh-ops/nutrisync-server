import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);

// A host probing "/" or "/health", or someone opening the deployed address in a browser, must get a clear answer and
// not the NOT_FOUND error.
describe('root and health routes', () => {
  const app = createApp();

  it('answers GET / and says where the API is', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.data.apiBase).toBe('/api');
  });

  it('answers GET /health like /api/health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('still returns NOT_FOUND for a route that does not exist, including one missing the /api prefix', async () => {
    const res = await request(app).get('/foods');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
