import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Exercise from '../models/Exercise.js';
import { clearDb, loginAdmin, makeAdmin, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const exerciseBody = (over = {}) => ({
  name: 'Test push-up', category: 'strength', muscleGroups: ['chest', 'triceps'], equipment: ['none'], difficulty: 'beginner',
  measurementType: 'reps', instructions: ['Lower.', 'Press.'], description: 'Basic.', ...over,
});

async function adminSession(role = ROLES.WORKOUT_ADMIN) {
  const session = await loginAdmin(app, await makeAdmin({ role }));
  return { ...session, send: (method, url, data) => session.agent[method](url).set('X-CSRF-Token', session.csrf).send(data) };
}

async function makeExercise(admin, over, publish = true) {
  const created = await admin.send('post', '/api/admin/exercises', exerciseBody(over));
  const id = created.body.data.exercise.id;
  if (publish) await admin.send('post', `/api/admin/exercises/${id}/publish`);
  return id;
}

describe('admin exercise management', () => {
  it('requires the workouts permissions and CSRF', async () => {
    const nutrition = await loginAdmin(app, await makeAdmin({ role: ROLES.NUTRITION_ADMIN }));
    expect((await nutrition.agent.get('/api/admin/exercises')).status).toBe(403);
    expect((await request(app).get('/api/admin/exercises')).status).toBe(401);
    const admin = await adminSession();
    expect((await admin.agent.post('/api/admin/exercises').send(exerciseBody())).status).toBe(403); // no CSRF header
  });

  it('creates drafts, publishes, updates, unpublishes and deletes', async () => {
    const admin = await adminSession();
    const created = await admin.send('post', '/api/admin/exercises', exerciseBody());
    expect(created.status).toBe(201);
    expect(created.body.data.exercise.status).toBe('draft');
    const id = created.body.data.exercise.id;

    expect((await request(app).get(`/api/exercises/${id}`)).status).toBe(404); // drafts are not public
    expect((await admin.send('post', `/api/admin/exercises/${id}/publish`)).status).toBe(200);
    expect((await request(app).get(`/api/exercises/${id}`)).status).toBe(200);

    const updated = await admin.send('patch', `/api/admin/exercises/${id}`, { difficulty: 'intermediate', mediaUrl: 'https://example.com/pushup.mp4' });
    expect(updated.body.data.exercise).toMatchObject({ difficulty: 'intermediate', mediaUrl: 'https://example.com/pushup.mp4' });
    const cleared = await admin.send('patch', `/api/admin/exercises/${id}`, { mediaUrl: '' });
    expect(cleared.body.data.exercise.mediaUrl).toBeUndefined();

    expect((await admin.send('post', `/api/admin/exercises/${id}/unpublish`)).status).toBe(200);
    expect((await admin.send('delete', `/api/admin/exercises/${id}`)).status).toBe(200);
  });

  it('validates input, media links and duplicates', async () => {
    const admin = await adminSession();
    const create = (over) => admin.send('post', '/api/admin/exercises', exerciseBody(over));
    expect((await create({ muscleGroups: [] })).status).toBe(422);
    expect((await create({ muscleGroups: ['wings'] })).status).toBe(422);
    expect((await create({ equipment: [] })).status).toBe(422);
    expect((await create({ difficulty: 'impossible' })).status).toBe(422);
    expect((await create({ measurementType: 'telepathy' })).status).toBe(422);
    expect((await create({ instructions: [] })).status).toBe(422);
    expect((await create({ mediaUrl: 'http://example.com/a.mp4' })).status).toBe(422); // https only
    expect((await create({ mediaUrl: 'javascript:alert(1)' })).status).toBe(422);
    expect((await create({ status: 'published' })).status).toBe(422); // cannot publish on create
    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
  });

  it('writes audit entries', async () => {
    const admin = await adminSession();
    const id = await makeExercise(admin);
    const logs = await AuditLog.find({ action: { $in: ['exercise.create', 'exercise.publish'] } }).lean();
    expect(logs.map((l) => l.action).sort()).toEqual(['exercise.create', 'exercise.publish']);
    expect(await Exercise.countDocuments()).toBe(1);
    expect(id).toBeTruthy();
  });
});

describe('public exercises', () => {
  async function library() {
    const admin = await adminSession();
    await makeExercise(admin, { name: 'Push-up' });
    await makeExercise(admin, { name: 'Dumbbell press', equipment: ['dumbbell', 'bench'], measurementType: 'weight_reps', difficulty: 'intermediate' });
    await makeExercise(admin, { name: 'Bodyweight squat', muscleGroups: ['quads', 'glutes'] });
    await makeExercise(admin, { name: 'Running', category: 'cardio', muscleGroups: ['quads'], measurementType: 'distance' });
    await makeExercise(admin, { name: 'Secret draft' }, false);
    return admin;
  }

  it('lists only published exercises, without internals', async () => {
    await library();
    const res = await request(app).get('/api/exercises');
    expect(res.body.pagination.total).toBe(4);
    expect(res.body.data.map((e) => e.name)).not.toContain('Secret draft');
    for (const hidden of ['status', 'createdBy', 'searchText', 'instructions']) expect(res.body.data[0]).not.toHaveProperty(hidden);
  });

  it('searches and filters, treating special characters literally', async () => {
    await library();
    expect((await request(app).get('/api/exercises?muscle=quads')).body.data.map((e) => e.name)).toEqual(['Bodyweight squat', 'Running']);
    expect((await request(app).get('/api/exercises?equipment=dumbbell')).body.data.map((e) => e.name)).toEqual(['Dumbbell press']);
    expect((await request(app).get('/api/exercises?difficulty=intermediate')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/exercises?category=cardio')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/exercises?q=squat')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/exercises?q=.*')).body.pagination.total).toBe(0);
    expect((await request(app).get('/api/exercises?muscle=wings')).status).toBe(422);
    expect((await request(app).get('/api/exercises?$where=1')).status).toBe(422);
  });

  it('shows details with rule-based alternatives and says nothing when none suit', async () => {
    await library();
    const list = (await request(app).get('/api/exercises?q=push')).body.data;
    const detail = await request(app).get(`/api/exercises/${list[0].id}`);
    expect(detail.body.data.exercise.instructions).toHaveLength(2);
    expect(detail.body.data.alternatives.map((a) => a.name)).toEqual(['Dumbbell press']); // same category, shares chest/triceps

    const running = (await request(app).get('/api/exercises?q=running')).body.data[0];
    expect((await request(app).get(`/api/exercises/${running.id}`)).body.data.alternatives).toEqual([]); // no other cardio exercise
  });
});

describe('admin workout plans', () => {
  const planBody = (ids, over = {}) => ({
    name: 'Starter plan', description: 'Easy.', goal: 'general_fitness', difficulty: 'beginner', weeks: 4,
    days: [
      { name: 'Day 1', exercises: [{ exercise: ids.pushup, sets: 3, reps: 10, restSeconds: 60 }, { exercise: ids.plank, sets: 3, durationSeconds: 30 }] },
      { name: 'Day 2', exercises: [{ exercise: ids.run, sets: 1, distanceMeters: 2000, durationSeconds: 900 }] },
    ],
    ...over,
  });

  async function setup() {
    const admin = await adminSession();
    const ids = {
      pushup: await makeExercise(admin, { name: 'Push-up' }),
      plank: await makeExercise(admin, { name: 'Plank', category: 'core', muscleGroups: ['core'], measurementType: 'time' }),
      run: await makeExercise(admin, { name: 'Running', category: 'cardio', muscleGroups: ['quads'], measurementType: 'distance' }),
      draft: await makeExercise(admin, { name: 'Draft move' }, false),
    };
    return { admin, ids };
  }

  it('creates a draft whose prescriptions fit each exercise, then publishes it for the public', async () => {
    const { admin, ids } = await setup();
    const created = await admin.send('post', '/api/admin/workout-plans', planBody(ids));
    expect(created.status).toBe(201);
    expect(created.body.data.plan.status).toBe('draft');
    const planId = created.body.data.plan.id;
    expect((await request(app).get(`/api/workout-plans/${planId}`)).status).toBe(404);

    expect((await admin.send('post', `/api/admin/workout-plans/${planId}/publish`)).status).toBe(200);
    const pub = await request(app).get(`/api/workout-plans/${planId}`);
    const plan = pub.body.data.plan;
    expect(plan).toMatchObject({ daysPerWeek: 2, exerciseCount: 3, weeks: 4 });
    expect(plan.days[0].exercises.map((e) => e.prescription)).toEqual(['3 x 10 reps', '3 x 30 s']);
    expect(plan.days[1].exercises[0].prescription).toBe('1 x 2 km (about 15 min)');
    expect(plan).not.toHaveProperty('status');

    const list = await request(app).get('/api/workout-plans');
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).not.toHaveProperty('days');
  });

  it('rejects entries that do not fit how the exercise is measured', async () => {
    const { admin, ids } = await setup();
    const bad = planBody(ids, { days: [{ name: 'Day 1', exercises: [{ exercise: ids.plank, sets: 3, reps: 10 }, { exercise: ids.pushup, sets: 3 }] }] });
    const res = await admin.send('post', '/api/admin/workout-plans', bad);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PLAN_EXERCISE_MISMATCH');
    expect(res.body.message).toMatch(/Plank: needs a duration/);
    expect(res.body.message).toMatch(/Push-up: needs reps/);
  });

  it('validates the plan itself', async () => {
    const { admin, ids } = await setup();
    const create = (over) => admin.send('post', '/api/admin/workout-plans', planBody(ids, over));
    expect((await create({ days: [] })).status).toBe(422);
    expect((await create({ weeks: 0 })).status).toBe(422);
    expect((await create({ goal: 'world_domination' })).status).toBe(422);
    expect((await create({ status: 'published' })).status).toBe(422);
    expect((await create({ days: [{ name: 'D', exercises: [{ exercise: '64b7f3c2a1b2c3d4e5f60718', sets: 1, reps: 5 }] }] })).body.code).toBe('EXERCISE_NOT_FOUND');
    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
  });

  it('only publishes when every exercise is published', async () => {
    const { admin, ids } = await setup();
    const created = await admin.send('post', '/api/admin/workout-plans', planBody(ids, { name: 'With draft', days: [{ name: 'D1', exercises: [{ exercise: ids.draft, sets: 2, reps: 8 }] }] }));
    const res = await admin.send('post', `/api/admin/workout-plans/${created.body.data.plan.id}/publish`);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PLAN_EXERCISE_UNPUBLISHED');
    expect(res.body.message).toMatch(/Draft move/);
  });

  it('protects exercises that a plan uses', async () => {
    const { admin, ids } = await setup();
    await admin.send('post', '/api/admin/workout-plans', planBody(ids));
    const del = await admin.send('delete', `/api/admin/exercises/${ids.pushup}`);
    expect(del.status).toBe(409);
    expect(del.body.code).toBe('EXERCISE_IN_PLAN');
    const change = await admin.send('patch', `/api/admin/exercises/${ids.pushup}`, { measurementType: 'time' });
    expect(change.status).toBe(409);
    expect((await admin.send('patch', `/api/admin/exercises/${ids.pushup}`, { description: 'Edited description.' })).status).toBe(200);
  });

  it('updates and deletes plans, with permissions enforced', async () => {
    const { admin, ids } = await setup();
    const created = await admin.send('post', '/api/admin/workout-plans', planBody(ids));
    const id = created.body.data.plan.id;
    const updated = await admin.send('patch', `/api/admin/workout-plans/${id}`, { weeks: 8, days: [{ name: 'Only day', exercises: [{ exercise: ids.pushup, sets: 2, reps: 12 }] }] });
    expect(updated.body.data.plan).toMatchObject({ weeks: 8, daysPerWeek: 1 });

    const limited = await loginAdmin(app, await makeAdmin({ role: ROLES.WORKOUT_ADMIN, revokedPermissions: ['workouts.delete'] }));
    expect((await limited.agent.delete(`/api/admin/workout-plans/${id}`).set('X-CSRF-Token', limited.csrf)).status).toBe(403);
    expect((await admin.send('delete', `/api/admin/workout-plans/${id}`)).status).toBe(200);
  });
});
