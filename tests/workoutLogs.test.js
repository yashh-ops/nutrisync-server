import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import Exercise from '../models/Exercise.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const TODAY = day(0);

async function seed() {
  const base = { category: 'strength', muscleGroups: ['chest'], equipment: ['none'], difficulty: 'beginner', instructions: ['Do it.'], status: 'published' };
  const pushup = await Exercise.create({ ...base, name: 'Push-up', slug: 'push-up', measurementType: 'reps' });
  const press = await Exercise.create({ ...base, name: 'Dumbbell press', slug: 'dumbbell-press', measurementType: 'weight_reps' });
  const plank = await Exercise.create({ ...base, name: 'Plank', slug: 'plank', category: 'core', muscleGroups: ['core'], measurementType: 'time' });
  const run = await Exercise.create({ ...base, name: 'Running', slug: 'running', category: 'cardio', muscleGroups: ['quads'], measurementType: 'distance' });
  const draft = await Exercise.create({ ...base, name: 'Draft move', slug: 'draft-move', measurementType: 'reps', status: 'draft' });
  const plan = await WorkoutPlan.create({
    name: 'Starter', slug: 'starter', goal: 'general_fitness', difficulty: 'beginner', weeks: 4, status: 'published',
    days: [{ name: 'Day 1', exercises: [{ exercise: press._id, sets: 2, reps: 10, restSeconds: 90 }, { exercise: plank._id, sets: 1, durationSeconds: 30 }] }],
  });
  return { pushup, press, plank, run, draft, plan };
}

const sessionId = (res) => res.body.data.session.id;
async function startFree(u, name = 'Quick workout', date = TODAY) {
  return u.send('post', '/api/workout-sessions', { date, from: { type: 'freeform', name } });
}
const addEx = (u, id, exercise) => u.send('post', `/api/workout-sessions/${id}/exercises`, { exerciseId: String(exercise._id) });
const saveSets = (u, id, entryId, sets) => u.send('put', `/api/workout-sessions/${id}/exercises/${entryId}/sets`, { sets });

// A finished session with one weight_reps exercise.
async function finishedSession(u, press, sets, date = TODAY) {
  const started = await startFree(u, 'Chest day', date);
  const id = sessionId(started);
  const added = await addEx(u, id, press);
  const entry = added.body.data.session.exercises[0];
  await saveSets(u, id, entry.id, sets);
  await u.send('post', `/api/workout-sessions/${id}/finish`, {});
  return id;
}

describe('access control', () => {
  it('requires a session and a CSRF token', async () => {
    expect((await request(app).get('/api/workout-sessions')).status).toBe(401);
    expect((await request(app).get('/api/my-workouts')).status).toBe(401);
    const u = await registerUser(app);
    expect((await u.agent.post('/api/workout-sessions').send({ date: TODAY, from: { type: 'freeform' } })).status).toBe(403);
  });
});

describe('my workouts', () => {
  it('creates, reads, updates and deletes a custom workout', async () => {
    const { pushup, plank } = await seed();
    const u = await registerUser(app);
    const created = await u.send('post', '/api/my-workouts', { name: 'My routine', exercises: [{ exercise: String(pushup._id), sets: 3, reps: 10 }, { exercise: String(plank._id), sets: 2, durationSeconds: 30 }] });
    expect(created.status).toBe(201);
    expect(created.body.data.workout.exercises.map((e) => e.prescription)).toEqual(['3 x 10 reps', '2 x 30 s']);
    const id = created.body.data.workout.id;

    const updated = await u.send('patch', `/api/my-workouts/${id}`, { name: 'Renamed' });
    expect(updated.body.data.workout.name).toBe('Renamed');
    expect((await u.agent.get('/api/my-workouts')).body.data).toEqual([expect.objectContaining({ id, name: 'Renamed', exerciseCount: 2 })]);
    expect((await u.send('delete', `/api/my-workouts/${id}`)).status).toBe(200);
    expect((await u.agent.get(`/api/my-workouts/${id}`)).status).toBe(404);
  });

  it('rejects entries that do not fit the exercise, unpublished exercises and unknown fields', async () => {
    const { pushup, plank, draft } = await seed();
    const u = await registerUser(app);
    const create = (exercises, extra = {}) => u.send('post', '/api/my-workouts', { name: 'Bad', exercises, ...extra });
    expect((await create([{ exercise: String(plank._id), sets: 2, reps: 10 }])).body.code).toBe('WORKOUT_EXERCISE_MISMATCH');
    expect((await create([{ exercise: String(pushup._id), sets: 2 }])).body.code).toBe('WORKOUT_EXERCISE_MISMATCH');
    expect((await create([{ exercise: String(draft._id), sets: 2, reps: 8 }])).body.code).toBe('EXERCISE_NOT_FOUND');
    expect((await create([])).status).toBe(422);
    expect((await create([{ exercise: String(pushup._id), sets: 2, reps: 8 }], { user: 'someone' })).status).toBe(422);
  });

  it('copies a plan day into the user\'s own workouts', async () => {
    const { plan } = await seed();
    const u = await registerUser(app);
    const res = await u.send('post', '/api/my-workouts/from-plan', { planId: String(plan._id), dayId: String(plan.days[0]._id) });
    expect(res.status).toBe(201);
    expect(res.body.data.workout.name).toBe('Starter: Day 1');
    expect(res.body.data.workout.exercises).toHaveLength(2);
  });

  it("never lets one user see or change another user's workouts", async () => {
    const { pushup } = await seed();
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const id = (await sarah.send('post', '/api/my-workouts', { name: 'Private', exercises: [{ exercise: String(pushup._id), sets: 1, reps: 5 }] })).body.data.workout.id;
    expect((await omar.agent.get('/api/my-workouts')).body.data).toEqual([]);
    expect((await omar.agent.get(`/api/my-workouts/${id}`)).status).toBe(404);
    expect((await omar.send('patch', `/api/my-workouts/${id}`, { name: 'Hacked' })).status).toBe(404);
    expect((await omar.send('delete', `/api/my-workouts/${id}`)).status).toBe(404);
  });
});

describe('starting a session', () => {
  it('starts from an official plan day with targets and the right number of sets', async () => {
    const { plan } = await seed();
    const u = await registerUser(app);
    const res = await u.send('post', '/api/workout-sessions', { date: TODAY, from: { type: 'plan', planId: String(plan._id), dayId: String(plan.days[0]._id) } });
    expect(res.status).toBe(201);
    const session = res.body.data.session;
    expect(session).toMatchObject({ name: 'Starter: Day 1', status: 'in_progress', sourceType: 'plan' });
    expect(session.exercises.map((e) => [e.exerciseName, e.sets.length, e.restSeconds])).toEqual([['Dumbbell press', 2, 90], ['Plank', 1, 60]]);
    expect(session.exercises[0].target).toMatchObject({ sets: 2, reps: 10 });
    expect(session.exercises[0].sets.every((s) => s.completed === false)).toBe(true);
  });

  it('starts from a custom workout and as freeform', async () => {
    const { pushup } = await seed();
    const u = await registerUser(app);
    const workoutId = (await u.send('post', '/api/my-workouts', { name: 'Mine', exercises: [{ exercise: String(pushup._id), sets: 3, reps: 10 }] })).body.data.workout.id;
    const custom = await u.send('post', '/api/workout-sessions', { date: TODAY, from: { type: 'custom', workoutId } });
    expect(custom.body.data.session.exercises[0].sets).toHaveLength(3);
    await u.send('delete', `/api/workout-sessions/${sessionId(custom)}`);
    const free = await startFree(u);
    expect(free.body.data.session.exercises).toEqual([]);
  });

  it('allows only one workout in progress and says how to resume it', async () => {
    await seed();
    const u = await registerUser(app);
    const first = await startFree(u);
    const second = await startFree(u, 'Another');
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('SESSION_IN_PROGRESS');
    expect(second.body.details.sessionId).toBe(sessionId(first));
  });

  it('validates the source and date', async () => {
    const { plan } = await seed();
    const u = await registerUser(app);
    const start = (body) => u.send('post', '/api/workout-sessions', body);
    expect((await start({ date: TODAY, from: { type: 'plan', planId: String(plan._id), dayId: '64b7f3c2a1b2c3d4e5f60718' } })).status).toBe(404);
    expect((await start({ date: TODAY, from: { type: 'mystery' } })).status).toBe(422);
    expect((await start({ date: day(5), from: { type: 'freeform' } })).status).toBe(422);
    expect((await start({ date: day(-400), from: { type: 'freeform' } })).status).toBe(422);
    expect((await start({ date: TODAY, from: { type: 'freeform' }, status: 'completed' })).status).toBe(422);
  });
});

describe('logging sets', () => {
  it('saves sets per measurement type and totals only completed sets', async () => {
    const { press, plank } = await seed();
    const u = await registerUser(app);
    const id = sessionId(await startFree(u));
    const pressEntry = (await addEx(u, id, press)).body.data.session.exercises[0];
    const plankEntry = (await addEx(u, id, plank)).body.data.session.exercises[1];

    const sets = [{ weightKg: 20, reps: 10, completed: true }, { weightKg: 20, reps: 8, completed: true }, { weightKg: 25, reps: 6, completed: true }, { completed: false }];
    const res = await saveSets(u, id, pressEntry.id, sets);
    expect(res.status).toBe(200);
    expect(res.body.data.session.totals).toEqual({ setsCompleted: 3, volumeKg: 510 });
    expect(res.body.data.session.exercises[0].summary).toMatchObject({ topWeightKg: 25, bestEstimatedOneRepMaxKg: 30 });

    const timed = await saveSets(u, id, plankEntry.id, [{ durationSeconds: 45, completed: true }]);
    expect(timed.body.data.session.exercises[1].summary.totalSeconds).toBe(45);
  });

  it('rejects sets that do not fit the exercise or are completed without their values', async () => {
    const { press, plank } = await seed();
    const u = await registerUser(app);
    const id = sessionId(await startFree(u));
    const pressEntry = (await addEx(u, id, press)).body.data.session.exercises[0];
    const plankEntry = (await addEx(u, id, plank)).body.data.session.exercises[1];

    const noWeight = await saveSets(u, id, pressEntry.id, [{ reps: 8, completed: true }]);
    expect(noWeight.status).toBe(422);
    expect(noWeight.body.code).toBe('INVALID_SET');
    expect(noWeight.body.message).toMatch(/Set 1: needs weight/);
    expect((await saveSets(u, id, plankEntry.id, [{ reps: 8, durationSeconds: 30, completed: true }])).status).toBe(422);
    expect((await saveSets(u, id, pressEntry.id, [{ weightKg: -5, reps: 8, completed: true }])).status).toBe(422);
    expect((await saveSets(u, id, pressEntry.id, [{ weightKg: 20, reps: 8, completed: true, extra: 1 }])).status).toBe(422);
    expect((await saveSets(u, id, pressEntry.id, Array.from({ length: 21 }, () => ({ completed: false })))).status).toBe(422);
    expect((await saveSets(u, id, pressEntry.id, [{ weightKg: 0, reps: 12, completed: true }])).status).toBe(200); // weight 0 is allowed
  });

  it('adds and removes exercises, only published ones', async () => {
    const { press, draft } = await seed();
    const u = await registerUser(app);
    const id = sessionId(await startFree(u));
    expect((await addEx(u, id, draft)).status).toBe(404);
    const added = await addEx(u, id, press);
    expect(added.body.data.session.exercises[0].sets).toHaveLength(3);
    const entryId = added.body.data.session.exercises[0].id;
    expect((await u.send('delete', `/api/workout-sessions/${id}/exercises/${entryId}`)).body.data.session.exercises).toEqual([]);
    expect((await u.send('delete', `/api/workout-sessions/${id}/exercises/${entryId}`)).status).toBe(404);
  });
});

describe('finishing and history', () => {
  it('needs a completed set to finish, then locks the session', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    const id = sessionId(await startFree(u));
    const entry = (await addEx(u, id, press)).body.data.session.exercises[0];

    const empty = await u.send('post', `/api/workout-sessions/${id}/finish`, {});
    expect(empty.status).toBe(422);
    expect(empty.body.code).toBe('NO_COMPLETED_SETS');

    await saveSets(u, id, entry.id, [{ weightKg: 20, reps: 10, completed: true }]);
    const done = await u.send('post', `/api/workout-sessions/${id}/finish`, { notes: 'Felt good' });
    expect(done.status).toBe(200);
    expect(done.body.data.session).toMatchObject({ status: 'completed', notes: 'Felt good' });
    expect(done.body.data.session.durationSeconds).toBeLessThan(60);

    expect((await saveSets(u, id, entry.id, [{ weightKg: 99, reps: 1, completed: true }])).body.code).toBe('SESSION_COMPLETED');
    expect((await u.send('post', `/api/workout-sessions/${id}/finish`, {})).status).toBe(409);
    expect((await startFree(u, 'Next')).status).toBe(201); // a finished session no longer blocks a new one
  });

  it('shows how each exercise went last time while logging a new session', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    await finishedSession(u, press, [{ weightKg: 20, reps: 10, completed: true }, { weightKg: 25, reps: 6, completed: true }], day(-7));

    const id = sessionId(await startFree(u, 'Next week'));
    const session = (await addEx(u, id, press)).body.data.session;
    expect(session.exercises[0].previous).toMatchObject({ date: day(-7), topWeightKg: 25, volumeKg: 350 });
    expect(session.exercises[0].previous.sets).toEqual([{ weightKg: 20, reps: 10 }, { weightKg: 25, reps: 6 }]);
  });

  it('has no "previous" the first time, and never invents one', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    const id = sessionId(await startFree(u));
    const session = (await addEx(u, id, press)).body.data.session;
    expect(session.exercises[0].previous).toBeUndefined();
  });

  it('lists sessions with totals and builds exercise history and personal bests', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    await finishedSession(u, press, [{ weightKg: 20, reps: 10, completed: true }, { weightKg: 20, reps: 8, completed: true }], day(-7));
    await finishedSession(u, press, [{ weightKg: 25, reps: 6, completed: true }], day(-1));

    const list = await u.agent.get('/api/workout-sessions?status=completed');
    expect(list.body.pagination.total).toBe(2);
    expect(list.body.data.map((s) => [s.date, s.setsCompleted, s.volumeKg])).toEqual([[day(-1), 1, 150], [day(-7), 2, 360]]);

    const history = await u.agent.get(`/api/workout-sessions/exercise-history/${press.id}`);
    expect(history.body.data.history.map((p) => p.date)).toEqual([day(-7), day(-1)]);
    expect(history.body.data.personalBests).toEqual({ maxWeightKg: 25, bestEstimatedOneRepMaxKg: 30, mostReps: 18 });

    const none = await u.agent.get('/api/workout-sessions/exercise-history/64b7f3c2a1b2c3d4e5f60718');
    expect(none.body.data).toMatchObject({ history: [], personalBests: {} });
  });

  it('summarises only days that have completed sessions', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    await finishedSession(u, press, [{ weightKg: 20, reps: 10, completed: true }], day(-2));
    await startFree(u, 'Unfinished'); // in progress: not counted
    const res = await u.agent.get(`/api/workout-sessions/summary?from=${day(-6)}&to=${TODAY}`);
    expect(res.body.data.days).toEqual([{ date: day(-2), sessions: 1, setsCompleted: 1, volumeKg: 200, durationSeconds: expect.any(Number) }]);
    expect((await u.agent.get(`/api/workout-sessions/summary?from=${day(-100)}&to=${TODAY}`)).status).toBe(422);
  });
});

describe('privacy and protected content', () => {
  it("never exposes, edits or deletes another user's sessions, history or summaries", async () => {
    const { press } = await seed();
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const id = await finishedSession(sarah, press, [{ weightKg: 20, reps: 10, completed: true }]);

    expect((await omar.agent.get('/api/workout-sessions')).body.data).toEqual([]);
    expect((await omar.agent.get(`/api/workout-sessions/${id}`)).status).toBe(404);
    expect((await omar.send('delete', `/api/workout-sessions/${id}`)).status).toBe(404);
    expect((await omar.send('post', `/api/workout-sessions/${id}/finish`, {})).status).toBe(404);
    expect((await omar.agent.get(`/api/workout-sessions/exercise-history/${press.id}`)).body.data.history).toEqual([]);
    expect((await omar.agent.get(`/api/workout-sessions/summary?from=${day(-3)}&to=${TODAY}`)).body.data.days).toEqual([]);
    expect((await sarah.agent.get(`/api/workout-sessions/${id}`)).status).toBe(200);
  });

  it('keeps history readable after an exercise is renamed, and protects used exercises from deletion', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    const id = await finishedSession(u, press, [{ weightKg: 20, reps: 10, completed: true }]);

    await Exercise.updateOne({ _id: press._id }, { name: 'Renamed press' });
    expect((await u.agent.get(`/api/workout-sessions/${id}`)).body.data.session.exercises[0].exerciseName).toBe('Dumbbell press');

    const admin = await loginAdmin(app, await makeAdmin({ role: 'workout_admin' }));
    const del = await admin.agent.delete(`/api/admin/exercises/${press._id}`).set('X-CSRF-Token', admin.csrf);
    expect(del.status).toBe(409);
    expect(['EXERCISE_IN_USE', 'EXERCISE_IN_PLAN']).toContain(del.body.code);
    const change = await admin.agent.patch(`/api/admin/exercises/${press._id}`).set('X-CSRF-Token', admin.csrf).send({ measurementType: 'time' });
    expect(change.status).toBe(409);
  });

  it('lets a user delete their own session', async () => {
    const { press } = await seed();
    const u = await registerUser(app);
    const id = await finishedSession(u, press, [{ weightKg: 20, reps: 10, completed: true }]);
    expect((await u.send('delete', `/api/workout-sessions/${id}`)).status).toBe(200);
    expect((await u.agent.get(`/api/workout-sessions/${id}`)).status).toBe(404);
  });
});
