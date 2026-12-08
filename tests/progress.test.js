import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import User from '../models/User.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { weekStart } from '../services/progressRules.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { clearDb, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const TODAY = new Date().toISOString().slice(0, 10);
const day = (offset = 0) => addDaysKey(TODAY, offset);
const oid = () => new mongoose.Types.ObjectId();

const meal = (u, date, calories = 500) => MealLog.create({
  user: u.user.id, date, mealType: 'lunch', food: oid(), foodName: 'Test food', baseUnit: 'g', quantity: 100,
  per100: { calories, proteinG: 10, carbsG: 50, fatG: 5 }, nutrition: { calories, proteinG: 10, carbsG: 50, fatG: 5 },
});
const water = (u, date, amountMl) => HydrationLog.create({ user: u.user.id, date, amountMl });
const workout = (u, date) => WorkoutSession.create({
  user: u.user.id, date, name: 'Test workout', sourceType: 'freeform', status: 'completed', completedAt: new Date(), durationSeconds: 1800,
  exercises: [{ exercise: oid(), exerciseName: 'Press', measurementType: 'weight_reps', sets: [{ weightKg: 20, reps: 10, completed: true }] }],
});
const logWeight = (u, value, date = TODAY) => u.send('put', '/api/progress/measurements', { date, metric: 'weight', value });

describe('access control', () => {
  it('requires a session and a CSRF token', async () => {
    for (const url of ['/api/progress/overview', '/api/progress/measurements', '/api/goals', '/api/account/export']) expect((await request(app).get(url)).status).toBe(401);
    const u = await registerUser(app);
    expect((await u.agent.put('/api/progress/measurements').send({ date: TODAY, metric: 'weight', value: 70 })).status).toBe(403);
  });
});

describe('body measurements', () => {
  it('saves a value per metric per day, replacing an earlier value for the same day', async () => {
    const u = await registerUser(app);
    expect((await logWeight(u, 70.4)).body.data.measurement).toMatchObject({ date: TODAY, metric: 'weight', value: 70.4 });
    await logWeight(u, 70.1);
    await u.send('put', '/api/progress/measurements', { date: TODAY, metric: 'waist', value: 82 });
    const list = await u.agent.get('/api/progress/measurements?metric=weight');
    expect(list.body.data.measurements.map((m) => m.value)).toEqual([70.1]);
    expect(await ProgressMeasurement.countDocuments()).toBe(2);
  });

  it('returns history oldest first, the latest value per metric, and deletes', async () => {
    const u = await registerUser(app);
    await logWeight(u, 71, day(-10));
    await logWeight(u, 70, day(-1));
    await u.send('put', '/api/progress/measurements', { date: day(-3), metric: 'waist', value: 81 });
    const history = await u.agent.get(`/api/progress/measurements?metric=weight&from=${day(-20)}&to=${TODAY}`);
    expect(history.body.data.measurements.map((m) => m.date)).toEqual([day(-10), day(-1)]);

    const latest = (await u.agent.get('/api/progress/measurements/latest')).body.data.latest;
    expect(Object.fromEntries(latest.map((m) => [m.metric, m.value]))).toEqual({ weight: 70, waist: 81 });

    const id = history.body.data.measurements[0].id;
    expect((await u.send('delete', `/api/progress/measurements/${id}`)).status).toBe(200);
    expect((await u.send('delete', `/api/progress/measurements/${id}`)).status).toBe(404);
  });

  it('validates metric, range, date and unknown fields', async () => {
    const u = await registerUser(app);
    const put = (body) => u.send('put', '/api/progress/measurements', { date: TODAY, metric: 'weight', value: 70, ...body });
    expect((await put({ value: 5 })).status).toBe(422); // weight must be 20 to 500 kg
    expect((await put({ metric: 'body_fat', value: 70 })).status).toBe(422);
    expect((await put({ metric: 'wingspan' })).status).toBe(422);
    expect((await put({ date: day(10) })).status).toBe(422);
    expect((await put({ date: 'soon' })).status).toBe(422);
    expect((await put({ user: 'someone' })).status).toBe(422);
    expect((await put({ metric: 'body_fat', value: 18 })).status).toBe(200);
  });

  it("never shows or deletes another user's measurements", async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const id = (await logWeight(sarah, 60)).body.data.measurement.id;
    expect((await omar.agent.get('/api/progress/measurements')).body.data.measurements).toEqual([]);
    expect((await omar.agent.get('/api/progress/measurements/latest')).body.data.latest).toEqual([]);
    expect((await omar.send('delete', `/api/progress/measurements/${id}`)).status).toBe(404);
  });
});

describe('goals', () => {
  it('creates weekly goals whose progress comes from saved records', async () => {
    const u = await registerUser(app);
    await meal(u, TODAY);
    await meal(u, TODAY, 300); // two entries on one day still count as one day
    await water(u, TODAY, 2500);
    await workout(u, TODAY);

    const make = (body) => u.send('post', '/api/goals', body);
    const food = await make({ type: 'nutrition_days', target: 2 });
    expect(food.status).toBe(201);
    expect(food.body.data.goal.progress.current).toMatchObject({ count: 1, target: 2, met: false });
    expect((await make({ type: 'hydration_days', target: 1 })).body.data.goal.progress.current.met).toBe(true); // 2500 ml beats the 2000 ml default
    expect((await make({ type: 'workouts_per_week', target: 1 })).body.data.goal.progress.current).toMatchObject({ count: 1, met: true });

    const list = await u.agent.get('/api/goals');
    expect(list.body.data.goals).toHaveLength(3);
  });

  it('builds streaks from finished weeks only and ignores weeks before the goal existed', async () => {
    const u = await registerUser(app);
    const thisMonday = weekStart(TODAY);
    for (const weeksAgo of [1, 2]) for (const d of [0, 1, 2]) await meal(u, addDaysKey(thisMonday, -7 * weeksAgo + d));
    await meal(u, addDaysKey(thisMonday, -28)); // too long ago to matter for a goal that starts 2 weeks back

    await Goal.create({ user: u.user.id, type: 'nutrition_days', target: 3, startDate: addDaysKey(thisMonday, -14) });
    const goal = (await u.agent.get('/api/goals')).body.data.goals[0];
    expect(goal.progress.completedWeeks.map((w) => w.met)).toEqual([true, true]);
    expect(goal.progress.streak.current).toBeGreaterThanOrEqual(2);
    expect(goal.progress.weeksTracked).toBe(2);
  });

  it('tracks a measurement goal from the latest value logged when it was created', async () => {
    const u = await registerUser(app);
    const noStart = await u.send('post', '/api/goals', { type: 'measurement_target', metric: 'weight', target: 65 });
    expect(noStart.status).toBe(422);
    expect(noStart.body.code).toBe('NO_MEASUREMENT');

    await logWeight(u, 70, day(-2));
    const created = await u.send('post', '/api/goals', { type: 'measurement_target', metric: 'weight', target: 65 });
    expect(created.status).toBe(201);
    expect(created.body.data.goal).toMatchObject({ startValue: 70, target: 65 });
    expect(created.body.data.goal.progress).toMatchObject({ currentValue: 70, percent: 0, direction: 'decrease', reached: false });

    await logWeight(u, 67.5, TODAY);
    const after = (await u.agent.get('/api/goals')).body.data.goals[0];
    expect(after.progress).toMatchObject({ currentValue: 67.5, percent: 50, change: -2.5, remaining: 2.5 });
  });

  it('rejects bad targets, metrics on weekly goals, duplicates and unknown fields', async () => {
    const u = await registerUser(app);
    const make = (body) => u.send('post', '/api/goals', body);
    expect((await make({ type: 'nutrition_days', target: 8 })).status).toBe(422);
    expect((await make({ type: 'nutrition_days', target: 0 })).status).toBe(422);
    expect((await make({ type: 'workouts_per_week', target: 3.5 })).status).toBe(422);
    expect((await make({ type: 'nutrition_days', target: 3, metric: 'weight' })).status).toBe(422);
    expect((await make({ type: 'measurement_target', metric: 'weight', target: 5 })).status).toBe(422);
    expect((await make({ type: 'mystery', target: 3 })).status).toBe(422);
    expect((await make({ type: 'nutrition_days', target: 3, user: 'someone' })).status).toBe(422);
    expect((await make({ type: 'nutrition_days', target: 3 })).status).toBe(201);
    const duplicate = await make({ type: 'nutrition_days', target: 5 });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('GOAL_EXISTS');
  });

  it('edits, archives, reactivates and deletes goals', async () => {
    const u = await registerUser(app);
    const id = (await u.send('post', '/api/goals', { type: 'workouts_per_week', target: 3 })).body.data.goal.id;
    expect((await u.send('patch', `/api/goals/${id}`, { target: 4 })).body.data.goal.target).toBe(4);
    expect((await u.send('patch', `/api/goals/${id}`, { target: 20 })).status).toBe(422);
    await u.send('patch', `/api/goals/${id}`, { status: 'archived' });
    expect((await u.agent.get('/api/goals')).body.data.goals).toEqual([]);
    expect((await u.agent.get('/api/goals?status=archived')).body.data.goals).toHaveLength(1);
    expect((await u.send('patch', `/api/goals/${id}`, { status: 'active' })).body.data.goal.status).toBe('active');
    expect((await u.send('delete', `/api/goals/${id}`)).status).toBe(200);
    expect((await u.send('patch', `/api/goals/${id}`, { target: 2 })).status).toBe(404);
  });

  it("never shows or changes another user's goals", async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const id = (await sarah.send('post', '/api/goals', { type: 'nutrition_days', target: 4 })).body.data.goal.id;
    expect((await omar.agent.get('/api/goals')).body.data.goals).toEqual([]);
    expect((await omar.send('patch', `/api/goals/${id}`, { target: 1 })).status).toBe(404);
    expect((await omar.send('delete', `/api/goals/${id}`)).status).toBe(404);
    expect((await omar.send('post', '/api/goals', { type: 'nutrition_days', target: 2 })).status).toBe(201); // not blocked by Sarah's goal
  });

  it('limits active goals', async () => {
    const u = await registerUser(app);
    await Goal.insertMany(Array.from({ length: 20 }, () => ({ user: u.user.id, type: 'measurement_target', metric: 'weight', target: 65, startValue: 70, startDate: TODAY, status: 'active' })));
    const res = await u.send('post', '/api/goals', { type: 'nutrition_days', target: 3 });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('GOAL_LIMIT');
  });
});

describe('overview', () => {
  // The week of Monday 9 March 2026. Records are inserted directly so the test controls every date.
  const overview = (u, query = 'period=week&date=2026-03-11') => u.agent.get(`/api/progress/overview?${query}`);

  it('builds a week from saved records, keeps empty days as null, and averages only logged days', async () => {
    const u = await registerUser(app);
    await meal(u, '2026-03-09', 2000);
    await meal(u, '2026-03-10', 1800);
    await water(u, '2026-03-09', 2200);
    await water(u, '2026-03-09', 300);
    await workout(u, '2026-03-10');
    await ProgressMeasurement.create({ user: u.user.id, date: '2026-03-09', metric: 'weight', value: 70 });
    await ProgressMeasurement.create({ user: u.user.id, date: '2026-03-12', metric: 'weight', value: 69.5 });

    const res = await overview(u);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect([data.from, data.to, data.daysInPeriod]).toEqual(['2026-03-09', '2026-03-15', 7]);
    expect(data.days.map((d) => d.calories)).toEqual([2000, 1800, null, null, null, null, null]);
    expect(data.days[0].waterMl).toBe(2500);
    expect(data.days[4].waterMl).toBeNull();
    expect(data.nutrition).toMatchObject({ daysLogged: 2, avgCalories: 1900 });
    expect(data.hydration).toMatchObject({ daysLogged: 1, daysTargetMet: 1, avgMl: 2500 });
    expect(data.workouts).toMatchObject({ sessions: 1, sets: 1, volumeKg: 200 });
    expect(data.measurements).toEqual([{ metric: 'weight', first: { date: '2026-03-09', value: 70 }, last: { date: '2026-03-12', value: 69.5 }, change: -0.5 }]);
  });

  it('builds a calendar month and reports nothing as null when there are no records', async () => {
    const u = await registerUser(app);
    const empty = (await overview(u, 'period=month&date=2026-02-14')).body.data;
    expect([empty.from, empty.to, empty.daysInPeriod]).toEqual(['2026-02-01', '2026-02-28', 28]);
    expect([empty.nutrition.avgCalories, empty.hydration.avgMl, empty.measurements]).toEqual([null, null, []]);
    expect(empty.days.every((d) => d.calories === null && d.waterMl === null && d.workouts === null)).toBe(true);
  });

  it("only uses the signed-in user's records and validates the query", async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await meal(sarah, '2026-03-09', 2000);
    expect((await overview(omar)).body.data.nutrition.daysLogged).toBe(0);
    expect((await overview(sarah, 'period=year')).status).toBe(422);
    expect((await overview(sarah, 'period=week&date=nope')).status).toBe(422);
    expect((await overview(sarah, 'period=week&unknown=1')).status).toBe(422);
  });
});

describe('data export and account deletion', () => {
  it('exports only the signed-in user\'s data as a download, without the password', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await meal(sarah, TODAY);
    await logWeight(sarah, 61);
    await meal(omar, TODAY);

    const res = await sarah.agent.get('/api/account/export');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="nutrisync-export-\d{4}-\d{2}-\d{2}\.json"/);
    const file = JSON.parse(res.text);
    expect(file.format).toBe('nutrisync-export-v1');
    expect(file.account.email).toBe('sarah@example.com');
    expect(file.mealLogs).toHaveLength(1);
    expect(file.bodyMeasurements).toHaveLength(1);
    expect(res.text).not.toMatch(/\$2[aby]\$/); // no password hash
    expect(res.text).not.toMatch(/omar@example.com/);
  });

  it('deletes the account and all its data only with the right password, and signs out', async () => {
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await meal(sarah, TODAY);
    await water(sarah, TODAY, 500);
    await logWeight(sarah, 61);
    await sarah.send('post', '/api/goals', { type: 'nutrition_days', target: 3 });
    await meal(omar, TODAY);

    const wrong = await sarah.send('post', '/api/account/delete', { password: 'Wrong1234' });
    expect(wrong.status).toBe(401);
    expect(await MealLog.countDocuments({ user: sarah.user.id })).toBe(1); // nothing was removed

    const done = await sarah.send('post', '/api/account/delete', { password: 'Passw0rdOK' });
    expect(done.status).toBe(200);
    for (const Model of [MealLog, HydrationLog, ProgressMeasurement, Goal]) expect(await Model.countDocuments({ user: sarah.user.id })).toBe(0);
    expect(await User.findById(sarah.user.id)).toBeNull();
    expect((await sarah.agent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'sarah@example.com', password: 'Passw0rdOK' })).status).toBe(401);

    expect(await MealLog.countDocuments({ user: omar.user.id })).toBe(1); // other users are untouched
    expect((await omar.agent.get('/api/auth/me')).status).toBe(200);
  });

  it('needs a password in the request body', async () => {
    const u = await registerUser(app);
    expect((await u.send('post', '/api/account/delete', {})).status).toBe(422);
    expect((await u.send('post', '/api/account/delete', { password: 'x', extra: 1 })).status).toBe(422);
  });

  it('rate-limits repeated export requests', async () => {
    const limited = createApp({ rateLimits: { exportMax: 2 } });
    const u = await registerUser(limited);
    expect((await u.agent.get('/api/account/export')).status).toBe(200);
    expect((await u.agent.get('/api/account/export')).status).toBe(200);
    const blocked = await u.agent.get('/api/account/export');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
  });
});
