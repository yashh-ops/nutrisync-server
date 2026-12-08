import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import User from '../models/User.js';
import { clearDb, startDb, stopDb } from './helpers.js';

const app = createApp();
const validUser = { name: 'Sarah Johnson', email: 'sarah@example.com', password: 'Passw0rdOK' };

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

async function signUp() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(validUser);
  return { agent, res, csrf: res.body.data?.csrfToken };
}

describe('registration', () => {
  it('creates an account, hashes the password and never returns it', async () => {
    const { res } = await signUp();
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe(validUser.email);
    expect(res.body.data.user.password).toBeUndefined();

    const stored = await User.findOne({ email: validUser.email }).select('+password');
    expect(stored.password).not.toBe(validUser.password);
    expect(stored.password.startsWith('$2')).toBe(true); // bcrypt hash
  });

  it('rejects a duplicate email', async () => {
    await signUp();
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('rejects weak passwords with field-level details', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...validUser, password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.details.some((d) => d.field === 'password')).toBe(true);
  });

  it('rejects unknown fields so users cannot set their own status', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...validUser, status: 'active', role: 'admin' });
    expect(res.status).toBe(422);
  });
});

describe('login and sessions', () => {
  it('logs in with correct credentials', async () => {
    await signUp();
    const res = await request(app).post('/api/auth/login').send({ email: validUser.email, password: validUser.password });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    await signUp();
    const wrongPassword = await request(app).post('/api/auth/login').send({ email: validUser.email, password: 'Wrong1234' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Wrong1234' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it('protects /me without a session and works with one', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const { agent } = await signUp();
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.csrfToken).toBeTruthy();
  });

  it('requires a CSRF token for state-changing requests', async () => {
    const { agent } = await signUp();
    const res = await agent.patch('/api/auth/password').send({ currentPassword: validUser.password, newPassword: 'NewPassw0rd1' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });

  it('logout ends the session', async () => {
    const { agent } = await signUp();
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('password change signs out other devices but keeps this one', async () => {
    const { agent, csrf } = await signUp();
    const otherDevice = request.agent(app);
    await otherDevice.post('/api/auth/login').send({ email: validUser.email, password: validUser.password });

    const res = await agent
      .patch('/api/auth/password')
      .set('X-CSRF-Token', csrf)
      .send({ currentPassword: validUser.password, newPassword: 'NewPassw0rd1' });
    expect(res.status).toBe(200);

    expect((await otherDevice.get('/api/auth/me')).status).toBe(401);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
  });

  it('blocks suspended accounts, including existing sessions', async () => {
    const { agent } = await signUp();
    await User.updateOne({ email: validUser.email }, { status: 'suspended' });
    expect((await agent.get('/api/auth/me')).status).toBe(403);
    const login = await request(app).post('/api/auth/login').send({ email: validUser.email, password: validUser.password });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('ACCOUNT_SUSPENDED');
  });
});
