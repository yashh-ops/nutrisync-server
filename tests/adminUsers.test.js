import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Exercise from '../models/Exercise.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import Recipe from '../models/Recipe.js';
import User from '../models/User.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const TODAY = new Date().toISOString().slice(0, 10);
const oid = () => new mongoose.Types.ObjectId();

async function admin(role = ROLES.SUPER_ADMIN, extra = {}) {
  const session = await loginAdmin(app, await makeAdmin({ role, ...extra }));
  return { ...session, send: (method, url, data) => session.agent[method](url).set('X-CSRF-Token', session.csrf).send(data) };
}
const meal = (userId, date = TODAY) => MealLog.create({
  user: userId, date, mealType: 'lunch', food: oid(), foodName: 'Secret meal', baseUnit: 'g', quantity: 100,
  per100: { calories: 500, proteinG: 10, carbsG: 50, fatG: 5 }, nutrition: { calories: 500, proteinG: 10, carbsG: 50, fatG: 5 },
});

describe('access control', () => {
  it('requires an admin session; a customer session is not enough', async () => {
    expect((await request(app).get('/api/admin/users')).status).toBe(401);
    expect((await request(app).get('/api/admin/dashboard')).status).toBe(401);
    const customer = await registerUser(app);
    expect((await customer.agent.get('/api/admin/users')).status).toBe(401);
  });

  it('gives each role only what its permissions allow', async () => {
    const target = await registerUser(app, 'member@example.com');
    const workout = await admin(ROLES.WORKOUT_ADMIN); // can view users, cannot suspend or delete
    expect((await workout.agent.get('/api/admin/users')).status).toBe(200);
    expect((await workout.send('patch', `/api/admin/users/${target.user.id}/status`, { status: 'suspended' })).status).toBe(403);
    expect((await workout.send('post', `/api/admin/users/${target.user.id}/delete`, { confirmEmail: 'member@example.com' })).status).toBe(403);
    expect((await workout.agent.patch(`/api/admin/users/${target.user.id}/status`).send({ status: 'suspended' })).status).toBe(403); // also fails CSRF first
    expect(await User.findById(target.user.id)).toBeTruthy();
  });
});

describe('listing and viewing users', () => {
  it('lists accounts with search, status filter and pagination, without any secret or health data', async () => {
    await registerUser(app, 'sarah@example.com');
    await registerUser(app, 'omar@example.com');
    const a = await admin();
    const all = await a.agent.get('/api/admin/users');
    expect(all.body.pagination.total).toBe(2);
    for (const hidden of ['password', 'tokenVersion', 'profile', 'preferences', 'hydrationTargets']) expect(all.body.data[0]).not.toHaveProperty(hidden);
    expect((await a.agent.get('/api/admin/users?q=omar')).body.data.map((u) => u.email)).toEqual(['omar@example.com']);
    expect((await a.agent.get('/api/admin/users?q=.*')).body.pagination.total).toBe(0); // special characters are literal
    expect((await a.agent.get('/api/admin/users?status=suspended')).body.data).toEqual([]);
    expect((await a.agent.get('/api/admin/users?limit=1&page=2')).body.data).toHaveLength(1);
    expect((await a.agent.get('/api/admin/users?status=banana')).status).toBe(422);
    expect((await a.agent.get('/api/admin/users?$where=1')).status).toBe(422);
  });

  it('shows aggregate activity only (never meal contents or weights) and only with analytics.view', async () => {
    const member = await registerUser(app, 'member@example.com');
    await meal(member.user.id);
    await HydrationLog.create({ user: member.user.id, date: TODAY, amountMl: 500 });
    await ProgressMeasurement.create({ user: member.user.id, date: TODAY, metric: 'weight', value: 83.7 });
    await Goal.create({ user: member.user.id, type: 'nutrition_days', target: 3, startDate: TODAY });
    await Goal.create({ user: member.user.id, type: 'measurement_target', metric: 'weight', target: 75, startValue: 83.7, startDate: TODAY });

    const full = await admin();
    const res = await full.agent.get(`/api/admin/users/${member.user.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: 'member@example.com', status: 'active' });
    expect(res.body.data.activity).toMatchObject({ hasLoggedData: true, lastActivityDate: TODAY, last30Days: { daysWithFoodLogged: 1, daysWithWaterLogged: 1, measurementsLogged: 1, workoutsCompleted: 0 } });
    expect(res.body.data.activity.goals).toEqual(expect.arrayContaining([{ type: 'nutrition_days', target: 3, thisWeek: { count: 1, met: false } }, { type: 'measurement_target', metric: 'weight' }]));
    const text = JSON.stringify(res.body);
    for (const secret of ['Secret meal', '83.7', '75', 'passwordHash']) expect(text).not.toContain(`"${secret}"`);
    expect(text).not.toMatch(/83\.7/);

    const limited = await admin(ROLES.WORKOUT_ADMIN, { revokedPermissions: ['analytics.view'] });
    expect((await limited.agent.get(`/api/admin/users/${member.user.id}`)).body.data).not.toHaveProperty('activity');
  });

  it('tells a user who has not logged anything apart from one who has', async () => {
    const quiet = await registerUser(app, 'quiet@example.com');
    const a = await admin();
    const res = await a.agent.get(`/api/admin/users/${quiet.user.id}`);
    expect(res.body.data.activity).toMatchObject({ hasLoggedData: false, lastActivityDate: null, last30Days: { daysWithFoodLogged: 0 } });
  });

  it('returns 404 for unknown ids and 422 for malformed ones', async () => {
    const a = await admin();
    expect((await a.agent.get('/api/admin/users/64b7f3c2a1b2c3d4e5f60718')).status).toBe(404);
    expect((await a.agent.get('/api/admin/users/not-an-id')).status).toBe(422);
  });
});

describe('suspending and reactivating', () => {
  it('signs the user out at once, blocks sign-in, and writes an audit entry; reactivation restores access', async () => {
    const member = await registerUser(app, 'member@example.com');
    const a = await admin();

    const suspended = await a.send('patch', `/api/admin/users/${member.user.id}/status`, { status: 'suspended', reason: 'Reported abuse' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.user.status).toBe('suspended');
    expect((await member.agent.get('/api/auth/me')).status).toBe(401); // existing session is gone
    const login = await request(app).post('/api/auth/login').send({ email: 'member@example.com', password: 'Passw0rdOK' });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('ACCOUNT_SUSPENDED');

    const log = await AuditLog.findOne({ action: 'user.suspend' }).lean();
    expect(log.metadata).toEqual({ reason: 'Reported abuse' });
    expect(JSON.stringify(log)).not.toContain('member@example.com');

    expect((await a.send('patch', `/api/admin/users/${member.user.id}/status`, { status: 'active' })).body.data.user.status).toBe('active');
    expect((await request(app).post('/api/auth/login').send({ email: 'member@example.com', password: 'Passw0rdOK' })).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'user.reactivate' })).toBe(1);
  });

  it('is idempotent, protects closed accounts, and validates input', async () => {
    const member = await registerUser(app, 'member@example.com');
    const a = await admin();
    const url = `/api/admin/users/${member.user.id}/status`;
    expect((await a.send('patch', url, { status: 'active' })).body.message).toBe('No change');
    expect((await a.send('patch', url, { status: 'deleted' })).status).toBe(422);
    expect((await a.send('patch', url, { status: 'suspended', extra: 1 })).status).toBe(422);
    await User.updateOne({ _id: member.user.id }, { status: 'deactivated' });
    expect((await a.send('patch', url, { status: 'active' })).body.code).toBe('USER_DEACTIVATED');
  });
});

describe('deleting an account', () => {
  it('needs the exact email, removes the user and all their data, and keeps others untouched', async () => {
    const member = await registerUser(app, 'member@example.com');
    const other = await registerUser(app, 'other@example.com');
    await meal(member.user.id);
    await meal(other.user.id);
    await Goal.create({ user: member.user.id, type: 'nutrition_days', target: 3, startDate: TODAY });
    const a = await admin();
    const url = `/api/admin/users/${member.user.id}/delete`;

    const wrong = await a.send('post', url, { confirmEmail: 'someone.else@example.com' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('CONFIRMATION_MISMATCH');
    expect(await MealLog.countDocuments({ user: member.user.id })).toBe(1);

    expect((await a.send('post', url, { confirmEmail: 'Member@Example.com', reason: 'User asked by email' })).status).toBe(200);
    expect(await User.findById(member.user.id)).toBeNull();
    expect(await MealLog.countDocuments({ user: member.user.id })).toBe(0);
    expect(await Goal.countDocuments({ user: member.user.id })).toBe(0);
    expect(await MealLog.countDocuments({ user: other.user.id })).toBe(1);
    expect((await member.agent.get('/api/auth/me')).status).toBe(401);

    const log = await AuditLog.findOne({ action: 'user.delete' }).lean();
    expect(log.resourceId).toBe(String(member.user.id));
    expect(log.metadata).toEqual({ reason: 'User asked by email' });
    expect(JSON.stringify(log)).not.toContain('member@example.com');
  });
});

describe('dashboard', () => {
  async function seedPlatform() {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await registerUser(app, 'quiet@example.com');
    await User.updateOne({ _id: omar.user.id }, { status: 'suspended' });
    await meal(sarah.user.id);
    await HydrationLog.create({ user: sarah.user.id, date: TODAY, amountMl: 300 }); // same user, second kind of record
    await meal(omar.user.id, '2000-01-01'); // long ago: not "active"

    const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
    const base = { category: category._id, cuisine: 'indian', baseUnit: 'g', dataSource: { kind: 'sample' }, nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 } };
    await Food.create({ ...base, name: 'A', slug: 'a', status: 'published' });
    await Food.create({ ...base, name: 'B', slug: 'b', status: 'published' });
    await Food.create({ ...base, name: 'C', slug: 'c', status: 'draft' });
    await Exercise.create({ name: 'Push-up', slug: 'push-up', category: 'strength', muscleGroups: ['chest'], equipment: ['none'], difficulty: 'beginner', measurementType: 'reps', instructions: ['Do it.'], status: 'published' });
    await Recipe.countDocuments();
  }

  it('shows real counts to a super admin, including active users counted once each', async () => {
    await seedPlatform();
    const a = await admin();
    const { sections } = (await a.agent.get('/api/admin/dashboard')).body.data;

    expect(sections.users.total).toBe(3);
    expect(sections.users.byStatus).toEqual({ active: 2, suspended: 1 });
    expect(sections.users.newLast7Days).toBe(3);
    expect(sections.users.registrationsPerDay).toHaveLength(30);
    expect(sections.users.registrationsPerDay.at(-1)).toEqual({ date: TODAY, count: 3 });
    expect(sections.engagement.activeLast7Days).toBe(1); // Sarah logged two kinds of things but counts once; Omar's record is old
    expect(sections.engagement.definition).toMatch(/saved/);
    expect(sections.content.foods).toEqual({ published: 2, draft: 1 });
    expect(sections.content.exercises).toEqual({ published: 1, draft: 0 });
    expect(sections.content.recipes).toEqual({ published: 0, draft: 0 }); // nothing invented
    expect(sections.recentActivity.length).toBeGreaterThan(0);
  });

  it('only includes the sections an admin may see', async () => {
    await seedPlatform();
    const nutrition = await admin(ROLES.NUTRITION_ADMIN, { revokedPermissions: ['analytics.view'] });
    const { sections } = (await nutrition.agent.get('/api/admin/dashboard')).body.data;
    expect(Object.keys(sections).sort()).toEqual(['content', 'users']);
    expect(Object.keys(sections.content).sort()).toEqual(['foods', 'recipes']); // no exercises or plans without workouts.view
    expect(sections).not.toHaveProperty('engagement');
    expect(sections).not.toHaveProperty('recentActivity');
  });

  it('is empty rather than fake on a brand-new platform', async () => {
    const a = await admin();
    const { sections } = (await a.agent.get('/api/admin/dashboard')).body.data;
    expect(sections.users.total).toBe(0);
    expect(sections.engagement).toMatchObject({ activeLast7Days: 0, activeLast30Days: 0 });
    expect(sections.content.foods).toEqual({ published: 0, draft: 0 });
  });
});
