import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const TODAY = new Date().toISOString().slice(0, 10);
const day = (offset = 0) => addDaysKey(TODAY, offset);
const oid = () => new mongoose.Types.ObjectId();

async function admin(role = ROLES.SUPER_ADMIN, extra = {}) {
  const session = await loginAdmin(app, await makeAdmin({ role, ...extra }));
  return session;
}
const meal = (userId, date, food) => MealLog.create({
  user: userId, date, mealType: 'lunch', food, foodName: 'x', baseUnit: 'g', quantity: 100,
  per100: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 }, nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 },
});
const session = (userId, date, extra = {}) => WorkoutSession.create({
  user: userId, date, name: 'W', sourceType: 'freeform', status: 'completed', completedAt: new Date(), durationSeconds: 600,
  exercises: [{ exercise: oid(), exerciseName: 'E', measurementType: 'reps', sets: [{ reps: 5, completed: true }] }], ...extra,
});
const get = (a, report, query = '') => a.agent.get(`/api/admin/reports/${report}${query ? `?${query}` : ''}`);

describe('access control and validation', () => {
  it('needs an admin session and analytics.view; export needs analytics.export', async () => {
    expect((await request(app).get('/api/admin/reports/nutrition')).status).toBe(401);
    const customer = await registerUser(app);
    expect((await customer.agent.get('/api/admin/reports/nutrition')).status).toBe(401);

    const noAnalytics = await admin(ROLES.WORKOUT_ADMIN, { revokedPermissions: ['analytics.view'] });
    expect((await get(noAnalytics, 'nutrition')).status).toBe(403);

    const viewer = await admin(ROLES.NUTRITION_ADMIN); // analytics.view by default, but not analytics.export
    expect((await get(viewer, 'nutrition')).status).toBe(200);
    expect((await viewer.agent.get('/api/admin/reports/nutrition/export')).status).toBe(403);
  });

  it('validates the report name and the date range', async () => {
    const a = await admin();
    expect((await get(a, 'secrets')).status).toBe(422);
    expect((await get(a, 'nutrition', 'from=2026-03-10&to=2026-03-01')).body.code).toBe('INVALID_RANGE');
    expect((await get(a, 'nutrition', 'from=2025-01-01&to=2026-03-01')).body.code).toBe('INVALID_RANGE');
    expect((await get(a, 'nutrition', 'from=nope')).status).toBe(422);
    expect((await get(a, 'nutrition', 'unknown=1')).status).toBe(422);
  });
});

describe('reports are aggregated and use real records', () => {
  it('user-activity: counts registrations and different active users once each', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await meal(sarah.user.id, day(-1), oid());
    await HydrationLog.create({ user: sarah.user.id, date: day(-1), amountMl: 300 }); // same person, second record type
    await meal(omar.user.id, day(-2), oid());
    const a = await admin();

    const res = (await get(a, 'user-activity', `from=${day(-3)}&to=${TODAY}`)).body.data;
    expect(res.definition).toMatch(/saved food, water, workout/);
    expect(res.summary).toEqual([{ label: 'Registrations', value: 2 }, { label: 'Different active users in the period', value: 2 }]);
    const rows = Object.fromEntries(res.tables[0].rows.map((r) => [r.date, r]));
    expect(Object.keys(rows)).toHaveLength(4);
    expect(rows[day(-1)].activeUsers).toBe(1);
    expect(rows[day(-2)].activeUsers).toBe(1);
    expect(rows[day(-3)]).toMatchObject({ registrations: 0, activeUsers: 0 });
    expect(rows[TODAY].registrations).toBe(2);
  });

  it('nutrition and workouts: daily people and totals, only completed workouts', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await meal(sarah.user.id, day(-1), oid());
    await meal(sarah.user.id, day(-1), oid());
    await meal(omar.user.id, day(-1), oid());
    await session(sarah.user.id, day(-1));
    await session(sarah.user.id, day(-1), { status: 'in_progress' });
    const a = await admin();

    const food = (await get(a, 'nutrition', `from=${day(-2)}&to=${day(-1)}`)).body.data;
    expect(food.tables[0].rows.find((r) => r.date === day(-1))).toMatchObject({ usersLogging: 2, entries: 3 });
    expect(food.summary).toEqual([{ label: 'Food entries', value: 3 }, { label: 'Different people logging food', value: 2 }, { label: 'Average days logged per person', value: 1 }]);

    const train = (await get(a, 'workouts', `from=${day(-2)}&to=${day(-1)}`)).body.data;
    expect(train.tables[0].rows.find((r) => r.date === day(-1))).toMatchObject({ usersTraining: 1, completedSessions: 1 });
  });

  it('goals: a snapshot of active goals by type, with no individual progress', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await Goal.create({ user: sarah.user.id, type: 'nutrition_days', target: 3, startDate: TODAY });
    await Goal.create({ user: omar.user.id, type: 'nutrition_days', target: 5, startDate: TODAY });
    await Goal.create({ user: omar.user.id, type: 'workouts_per_week', target: 2, startDate: TODAY, status: 'archived' });
    const a = await admin();
    const res = (await get(a, 'goals')).body.data;
    expect(res.tables[0].rows).toEqual([{ type: 'nutrition_days', activeGoals: 2, users: 2 }]);
    expect(res.summary).toEqual([{ label: 'Active goals', value: 2 }, { label: 'People with at least one active goal', value: 2 }]);
  });

  it('content: lists only items used by at least 3 different people', async () => {
    const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
    const base = { category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 } };
    const popular = await Food.create({ ...base, name: 'Popular roti', slug: 'popular-roti' });
    const rare = await Food.create({ ...base, name: 'Rare food', slug: 'rare-food' });
    const users = [await registerUser(app, 'a@example.com'), await registerUser(app, 'b@example.com'), await registerUser(app, 'c@example.com')];
    for (const u of users) await meal(u.user.id, day(-1), popular._id);
    for (const u of users.slice(0, 2)) await meal(u.user.id, day(-1), rare._id); // only two people
    const a = await admin();

    const foods = (await get(a, 'content', `from=${day(-3)}&to=${TODAY}`)).body.data.tables.find((t) => t.name === 'foods');
    expect(foods.rows).toEqual([{ name: 'Popular roti', count: 3, users: 3 }]);
    expect(JSON.stringify(foods)).not.toContain('Rare food');
  });

  it('operations: counts administrator actions without personal data', async () => {
    const a = await admin();
    const res = (await get(a, 'operations')).body.data;
    expect(res.tables[0].rows.find((r) => r.action === 'admin.login').count).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(res)).not.toMatch(/@example\.com/);
  });

  it('never exposes emails, names or ids of users in any report', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    await meal(sarah.user.id, day(-1), oid());
    await session(sarah.user.id, day(-1));
    const a = await admin();
    for (const report of ['user-activity', 'nutrition', 'workouts', 'goals', 'content', 'operations']) {
      const text = JSON.stringify((await get(a, report, `from=${day(-3)}&to=${TODAY}`)).body);
      expect(text, report).not.toContain('sarah@example.com');
      expect(text, report).not.toContain(String(sarah.user.id));
    }
  });

  it('reports zeros and empty lists rather than invented numbers on an empty platform', async () => {
    const a = await admin();
    const res = (await get(a, 'nutrition')).body.data;
    expect(res.summary.map((s) => s.value)).toEqual([0, 0, 0]);
    const content = (await get(a, 'content')).body.data;
    expect(content.tables.every((t) => t.rows.length === 0)).toBe(true);
  });
});

describe('CSV export', () => {
  it('downloads one table as CSV, audited, with formulas neutralised', async () => {
    const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
    const evil = await Food.create({ category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 }, name: '=SUM(1+1)', slug: 'evil' });
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com']) await meal((await registerUser(app, email)).user.id, day(-1), evil._id);
    const a = await admin();

    const res = await a.agent.get(`/api/admin/reports/content/export?table=foods&from=${day(-3)}&to=${TODAY}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="nutrisync-content-foods-/);
    expect(res.text.split('\r\n')[0]).toBe('Name,Times logged,People');
    expect(res.text).toContain("'=SUM(1+1)"); // not a live formula

    const log = await AuditLog.findOne({ action: 'report.export' }).lean();
    expect(log.metadata).toMatchObject({ table: 'foods' });
  });

  it('defaults to the first table and rejects unknown tables', async () => {
    const a = await admin();
    const first = await a.agent.get('/api/admin/reports/nutrition/export');
    expect(first.text.split('\r\n')[0]).toBe('Date,People logging,Entries');
    expect((await a.agent.get('/api/admin/reports/nutrition/export?table=nope')).status).toBe(404);
    expect((await a.agent.get('/api/admin/reports/nutrition/export?table=Bad Name!')).status).toBe(422);
  });
});
