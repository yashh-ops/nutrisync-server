import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import NutritionTarget from '../models/NutritionTarget.js';
import { clearDb, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const completeProfile = {
  dateOfBirth: '1990-05-20',
  sex: 'female',
  heightCm: 165,
  weightKg: 62,
  activityLevel: 'moderate',
  fitnessGoal: 'maintenance',
};

async function newUser(email = 'sarah@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Sarah Johnson', email, password: 'Passw0rdOK' });
  const csrf = res.body.data.csrfToken;
  return {
    agent,
    patch: (body) => agent.patch('/api/profile').set('X-CSRF-Token', csrf).send(body),
    put: (url, body) => agent.put(url).set('X-CSRF-Token', csrf).send(body),
    post: (url) => agent.post(url).set('X-CSRF-Token', csrf),
  };
}

describe('profile', () => {
  it('requires a session and a CSRF token', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
    const { agent } = await newUser();
    expect((await agent.patch('/api/profile').send({ name: 'New Name' })).status).toBe(403);
  });

  it('updates fields and lets the user remove optional values with null', async () => {
    const user = await newUser();
    await user.patch({ profile: { heightCm: 170, workoutsPerWeek: 3 } }).expect(200);
    const removed = await user.patch({ profile: { heightCm: null } });
    expect(removed.status).toBe(200);
    expect(removed.body.data.user.profile.heightCm).toBeUndefined();
    expect(removed.body.data.user.profile.workoutsPerWeek).toBe(3);
  });

  it('rejects unknown fields, bad ranges and attempts to change account status', async () => {
    const user = await newUser();
    expect((await user.patch({ status: 'active' })).status).toBe(422);
    expect((await user.patch({ profile: { weightKg: 5000 } })).status).toBe(422);
    expect((await user.patch({ profile: { fitnessGoal: 'become_superhuman' } })).status).toBe(422);
    expect((await user.patch({ profile: { dateOfBirth: '2999-01-01' } })).status).toBe(422);
    expect((await user.patch({})).status).toBe(422);
  });
});

describe('nutrition targets', () => {
  it('calculates and stores a target when the profile becomes complete', async () => {
    const user = await newUser();
    const res = await user.patch({ profile: completeProfile });
    expect(res.status).toBe(200);
    expect(res.body.data.target.status).toBe('calculated');

    const current = await user.agent.get('/api/nutrition/targets/current');
    expect(current.body.data.isEstimate).toBe(true);
    expect(current.body.data.target.source).toBe('calculated');
    expect(current.body.data.target.calories).toBeGreaterThan(1200);
    expect(current.body.data.target.assumptions.length).toBeGreaterThan(0);
    expect(current.body.data.disclaimer).toMatch(/not medical advice/i);
  });

  it('says exactly what is missing instead of inventing a target', async () => {
    const user = await newUser();
    const res = await user.patch({ profile: { heightCm: 170 } });
    expect(res.body.data.target.status).toBe('unavailable');
    expect(res.body.data.target.missing).toContain('weightKg');

    const current = await user.agent.get('/api/nutrition/targets/current');
    expect(current.body.data.target).toBeNull();
    expect(current.body.data.availability.status).toBe('unavailable');
  });

  it('does not calculate for under-18s', async () => {
    const user = await newUser();
    const year = new Date().getUTCFullYear() - 12;
    const res = await user.patch({ profile: { ...completeProfile, dateOfBirth: `${year}-01-01` } });
    expect(res.body.data.target).toMatchObject({ status: 'unavailable', reason: 'UNDER_18' });
  });

  it('keeps a manual target when the profile changes, and recalculate restores the calculated one', async () => {
    const user = await newUser();
    await user.patch({ profile: completeProfile });

    const manual = await user.put('/api/nutrition/targets/manual', { calories: 2000, proteinG: 120, carbsG: 220, fatG: 60 });
    expect(manual.status).toBe(200);
    expect(manual.body.data.isEstimate).toBe(false);

    const later = await user.patch({ profile: { weightKg: 70 } });
    expect(later.body.data.target.status).toBe('manual_kept');
    const stillManual = await user.agent.get('/api/nutrition/targets/current');
    expect(stillManual.body.data.target.calories).toBe(2000);
    expect(stillManual.body.data.target.source).toBe('manual');

    const back = await user.post('/api/nutrition/targets/recalculate');
    expect(back.status).toBe(200);
    expect(back.body.data.target.source).toBe('calculated');
    expect(back.body.data.target.calories).not.toBe(2000);
  });

  it('refuses to recalculate with an incomplete profile', async () => {
    const user = await newUser();
    const res = await user.post('/api/nutrition/targets/recalculate');
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PROFILE_INCOMPLETE');
  });

  it('returns the target that applied on a past date and validates the date', async () => {
    const user = await newUser();
    await user.patch({ profile: completeProfile });
    const before = await user.agent.get('/api/nutrition/targets/current?date=2000-01-01');
    expect(before.body.data.target).toBeNull(); // nothing existed back then, and we do not invent history
    expect((await user.agent.get('/api/nutrition/targets/current?date=not-a-date')).status).toBe(422);
  });

  it('keeps history instead of overwriting old rows', async () => {
    const user = await newUser();
    await user.patch({ profile: completeProfile });
    const mine = await NutritionTarget.findOne({});
    // Pretend the first target started long ago, then change the profile today.
    await NutritionTarget.updateOne({ _id: mine._id }, { effectiveFrom: '2000-01-01' });
    await user.patch({ profile: { weightKg: 75 } });

    const history = await user.agent.get('/api/nutrition/targets/history');
    expect(history.body.data).toHaveLength(2);
    expect(history.body.pagination.total).toBe(2);
    const old = await user.agent.get('/api/nutrition/targets/current?date=2000-01-15');
    expect(old.body.data.target.effectiveFrom).toBe('2000-01-01');
  });

  it("never shows one user another user's targets", async () => {
    const sarah = await newUser('sarah@example.com');
    const omar = await newUser('omar@example.com');
    await sarah.patch({ profile: completeProfile });

    const omarCurrent = await omar.agent.get('/api/nutrition/targets/current');
    expect(omarCurrent.body.data.target).toBeNull();
    const omarHistory = await omar.agent.get('/api/nutrition/targets/history');
    expect(omarHistory.body.data).toHaveLength(0);
  });

  it('validates manual targets', async () => {
    const user = await newUser();
    expect((await user.put('/api/nutrition/targets/manual', { calories: 100, proteinG: 10, carbsG: 10, fatG: 10 })).status).toBe(422);
    expect((await user.put('/api/nutrition/targets/manual', { calories: 2000, proteinG: 10, carbsG: 10, fatG: 10, user: 'x' })).status).toBe(422);
  });

  it("accepts the user's local date when it is within a day, and rejects far-off dates", async () => {
    const user = await newUser();
    const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

    const yesterday = await user.patch({ profile: completeProfile, today: day(-1) });
    expect(yesterday.status).toBe(200);
    expect(yesterday.body.data.target.target.effectiveFrom).toBe(day(-1));

    expect((await user.patch({ profile: { weightKg: 70 }, today: day(-5) })).status).toBe(422);
    expect((await user.put('/api/nutrition/targets/manual', { calories: 2000, proteinG: 100, carbsG: 200, fatG: 60, today: day(10) })).status).toBe(422);
  });
});

