import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);

describe('central error handling', () => {
  const app = createApp();

  it('returns a JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'The requested resource was not found', code: 'NOT_FOUND' });
  });

  it('returns a clean 400 for malformed JSON', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });

  it('blocks browser origins that are not on the allowlist', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CORS_ORIGIN_DENIED');
  });

  it('answers the health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });
});

describe('rate limiting', () => {
  it('returns 429 with the standard error shape after too many failed logins', async () => {
    const app = createApp({ rateLimits: { authMax: 3 } });
    const attempt = () => request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'Wrong1234' });

    for (let i = 0; i < 3; i += 1) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ success: false, code: 'RATE_LIMITED' });
  });
});
