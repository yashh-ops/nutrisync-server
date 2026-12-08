import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import HydrationLog from '../models/HydrationLog.js';
import { clearDb, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const TODAY = day(0);
const dayOf = (u, date = TODAY) => u.agent.get(`/api/hydration?date=${date}`);
const log = (u, amountMl, date = TODAY) => u.send('post', '/api/hydration/entries', { date, amountMl });

describe('access control', () => {
  it('requires a session and a CSRF token', async () => {
    expect((await request(app).get('/api/hydration')).status).toBe(401);
    const u = await registerUser(app);
    expect((await u.agent.post('/api/hydration/entries').send({ date: TODAY, amountMl: 250 })).status).toBe(403);
  });
});

describe('logging water', () => {
  it('saves entries and totals the day from them, with the default target flagged as a default', async () => {
    const u = await registerUser(app);
    expect((await log(u, 250)).status).toBe(201);
    await log(u, 500);
    const res = (await dayOf(u)).body.data;
    expect(res.entries.map((e) => e.amountMl)).toEqual([250, 500]);
    expect(res.totalMl).toBe(750);
    expect(res.target).toEqual({ ml: 2000, effectiveFrom: null, isDefault: true });
    expect(res.progress).toEqual({ remainingMl: 1250, percent: 38 });
  });

  it('shows an empty day honestly', async () => {
    const u = await registerUser(app);
    const res = (await dayOf(u, day(-3))).body.data;
    expect(res.entries).toEqual([]);
    expect(res.totalMl).toBe(0);
  });

  it('validates amounts, dates and unknown fields', async () => {
    const u = await registerUser(app);
    expect((await log(u, 5)).status).toBe(422);
    expect((await log(u, 6000)).status).toBe(422);
    expect((await log(u, 250.5)).status).toBe(422);
    expect((await log(u, 250, 'nope')).status).toBe(422);
    expect((await log(u, 250, day(5))).status).toBe(422);
    expect((await u.send('post', '/api/hydration/entries', { date: TODAY, amountMl: 250, user: 'x' })).status).toBe(422);
  });

  it('stops unrealistic totals', async () => {
    const u = await registerUser(app);
    await HydrationLog.insertMany(Array.from({ length: 4 }, () => ({ user: u.user.id, date: TODAY, amountMl: 5000 })));
    const res = await log(u, 1000);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('DAY_LIMIT');
  });
});

describe('editing and deleting', () => {
  it('edits and removes entries and the totals follow', async () => {
    const u = await registerUser(app);
    const entry = (await log(u, 250)).body.data.entry;
    const edited = await u.send('patch', `/api/hydration/entries/${entry.id}`, { amountMl: 400 });
    expect(edited.body.data.entry.amountMl).toBe(400);
    expect((await dayOf(u)).body.data.totalMl).toBe(400);

    expect((await u.send('patch', `/api/hydration/entries/${entry.id}`, { amountMl: 1 })).status).toBe(422);
    expect((await u.send('delete', `/api/hydration/entries/${entry.id}`)).status).toBe(200);
    expect((await dayOf(u)).body.data.totalMl).toBe(0);
    expect((await u.send('delete', `/api/hydration/entries/${entry.id}`)).status).toBe(404);
  });

  it("never lets one user touch another user's entries", async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const entry = (await log(sarah, 300)).body.data.entry;

    expect((await dayOf(omar)).body.data.entries).toEqual([]);
    expect((await omar.send('patch', `/api/hydration/entries/${entry.id}`, { amountMl: 1000 })).status).toBe(404);
    expect((await omar.send('delete', `/api/hydration/entries/${entry.id}`)).status).toBe(404);
    expect((await dayOf(sarah)).body.data.totalMl).toBe(300);
  });
});

describe('daily target', () => {
  it('can be changed, applies from today, and keeps the old target for earlier days', async () => {
    const u = await registerUser(app);
    await log(u, 1000, day(-1));
    await log(u, 1000);

    const set = await u.send('put', '/api/hydration/target', { ml: 3000 });
    expect(set.status).toBe(200);
    expect(set.body.data.target).toMatchObject({ ml: 3000, isDefault: false });

    expect((await dayOf(u)).body.data.target.ml).toBe(3000);
    expect((await dayOf(u, day(-1))).body.data.target).toMatchObject({ ml: 2000, isDefault: true }); // yesterday kept the default

    await u.send('put', '/api/hydration/target', { ml: 2500 }); // same day: replaced, not duplicated
    expect((await dayOf(u)).body.data.target.ml).toBe(2500);
  });

  it('validates the target and the date hint', async () => {
    const u = await registerUser(app);
    expect((await u.send('put', '/api/hydration/target', { ml: 100 })).status).toBe(422);
    expect((await u.send('put', '/api/hydration/target', { ml: 99999 })).status).toBe(422);
    expect((await u.send('put', '/api/hydration/target', { ml: 2000, today: day(-5) })).status).toBe(422);
  });
});

describe('history', () => {
  it('lists only days with entries, each with the target that applied that day', async () => {
    const u = await registerUser(app);
    await log(u, 500, day(-2));
    await log(u, 700, day(-2));
    await u.send('put', '/api/hydration/target', { ml: 3000 });
    await log(u, 1500);

    const res = await u.agent.get(`/api/hydration/summary?from=${day(-6)}&to=${TODAY}`);
    expect(res.status).toBe(200);
    expect(res.body.data.days).toEqual([
      { date: day(-2), totalMl: 1200, entryCount: 2, targetMl: 2000, percent: 60 },
      { date: TODAY, totalMl: 1500, entryCount: 1, targetMl: 3000, percent: 50 },
    ]);
  });

  it('validates the range and never returns another user\'s days', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await log(sarah, 500);
    expect((await omar.agent.get(`/api/hydration/summary?from=${day(-3)}&to=${TODAY}`)).body.data.days).toEqual([]);
    expect((await omar.agent.get(`/api/hydration/summary?from=${day(-100)}&to=${TODAY}`)).status).toBe(422);
  });
});
