import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import MealLog from '../models/MealLog.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const TODAY = day(0);

async function seedFoods() {
  const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
  const base = { category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' } };
  const roti = await Food.create({ ...base, name: 'Roti', slug: 'roti', nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 }, servings: [{ label: '1 medium roti', amount: 40 }] });
  const apple = await Food.create({ ...base, name: 'Apple', slug: 'apple', nutrition: { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 } }); // fibre unknown
  const draft = await Food.create({ ...base, name: 'Draft food', slug: 'draft', status: 'draft', nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 } });
  return { roti, apple, draft };
}

const dayOf = (u, date = TODAY) => u.agent.get(`/api/meals?date=${date}`);

describe('access control', () => {
  it('requires a session and a CSRF token', async () => {
    const { roti } = await seedFoods();
    expect((await request(app).get('/api/meals')).status).toBe(401);
    const u = await registerUser(app);
    const noCsrf = await u.agent.post('/api/meals/entries').send({ date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 });
    expect(noCsrf.status).toBe(403);
  });
});

describe('logging meals', () => {
  it('logs by amount and by serving, and totals the day from saved entries', async () => {
    const { roti, apple } = await seedFoods();
    const u = await registerUser(app);

    const byAmount = await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'breakfast', foodId: roti.id, quantity: 80 });
    expect(byAmount.status).toBe(201);
    expect(byAmount.body.data.entry.nutrition).toEqual({ calories: 240, proteinG: 7.2, carbsG: 44.8, fatG: 2.8, fiberG: 4 });

    const servingId = String(roti.servings[0]._id);
    const byServing = await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, servingId, count: 2 });
    expect(byServing.body.data.entry).toMatchObject({ quantity: 80, servingLabel: '1 medium roti', servingCount: 2 });

    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'snack', foodId: apple.id, quantity: 180 });

    const res = await dayOf(u);
    expect(res.status).toBe(200);
    const { meals, totals } = res.body.data;
    expect(meals.breakfast.entries).toHaveLength(1);
    expect(meals.dinner.entries).toEqual([]);
    expect(totals.calories).toBe(240 + 240 + 94); // apple: 52 x 1.8 = 93.6 -> 94
    expect(totals.entryCount).toBe(3);
    expect(totals.entriesMissingFiber).toBe(1); // the apple has unknown fibre, so it is not counted as zero
    expect(totals.fiberG).toBe(8);
  });

  it('only allows published foods and valid input', async () => {
    const { roti, draft } = await seedFoods();
    const u = await registerUser(app);
    const log = (body) => u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100, ...body });

    expect((await log({ foodId: draft.id })).status).toBe(404);
    expect((await log({ foodId: '64b7f3c2a1b2c3d4e5f60718' })).status).toBe(404);
    expect((await log({ quantity: -5 })).status).toBe(422);
    expect((await log({ quantity: 20000 })).status).toBe(422);
    expect((await log({ mealType: 'brunch' })).status).toBe(422);
    expect((await log({ date: 'yesterday' })).status).toBe(422);
    expect((await log({ date: day(5) })).status).toBe(422);
    expect((await log({ date: day(-400) })).status).toBe(422);
    expect((await log({ servingId: String(roti.servings[0]._id), count: 2 })).status).toBe(422); // both quantity and serving
    expect((await log({ nutrition: { calories: 1 } })).status).toBe(422); // cannot send own numbers
    expect((await log({ user: '64b7f3c2a1b2c3d4e5f60718' })).status).toBe(422); // cannot choose the owner
  });

  it('stops a day from growing without limit', async () => {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    const template = { user: u.user.id, date: TODAY, mealType: 'snack', food: roti._id, foodName: 'Roti', baseUnit: 'g', quantity: 10, per100: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5 }, nutrition: { calories: 30, proteinG: 0.9, carbsG: 5.6, fatG: 0.4 } };
    await MealLog.insertMany(Array.from({ length: 200 }, () => ({ ...template })));
    const res = await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'snack', foodId: roti.id, quantity: 10 });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('DAY_FULL');
  });
});

describe('editing and removing entries', () => {
  async function logged() {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    const servingId = String(roti.servings[0]._id);
    const byAmount = (await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 })).body.data.entry;
    const byServing = (await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'dinner', foodId: roti.id, servingId, count: 1 })).body.data.entry;
    return { u, roti, byAmount, byServing };
  }

  it('recalculates when the quantity changes and updates the day total', async () => {
    const { u, byAmount } = await logged();
    const res = await u.send('patch', `/api/meals/entries/${byAmount.id}`, { quantity: 50 });
    expect(res.status).toBe(200);
    expect(res.body.data.entry.nutrition.calories).toBe(150);
    expect((await dayOf(u)).body.data.totals.calories).toBe(150 + 120);
  });

  it('edits the count of serving entries, and a direct amount replaces the serving', async () => {
    const { u, byServing, byAmount } = await logged();
    const counted = await u.send('patch', `/api/meals/entries/${byServing.id}`, { count: 3 });
    expect(counted.body.data.entry).toMatchObject({ quantity: 120, servingCount: 3 });

    expect((await u.send('patch', `/api/meals/entries/${byAmount.id}`, { count: 2 })).body.code).toBe('NOT_SERVING_ENTRY');

    const direct = await u.send('patch', `/api/meals/entries/${byServing.id}`, { quantity: 30 });
    expect(direct.body.data.entry.servingLabel).toBeUndefined();
  });

  it('moves an entry to another meal and removes entries', async () => {
    const { u, byAmount } = await logged();
    const moved = await u.send('patch', `/api/meals/entries/${byAmount.id}`, { mealType: 'snack' });
    expect(moved.body.data.entry.mealType).toBe('snack');

    expect((await u.send('delete', `/api/meals/entries/${byAmount.id}`)).status).toBe(200);
    const after = (await dayOf(u)).body.data;
    expect(after.meals.snack.entries).toEqual([]);
    expect(after.totals.entryCount).toBe(1);
    expect((await u.send('patch', `/api/meals/entries/${byAmount.id}`, { quantity: 10 })).status).toBe(404);
  });

  it('rejects empty or conflicting updates', async () => {
    const { u, byAmount } = await logged();
    expect((await u.send('patch', `/api/meals/entries/${byAmount.id}`, {})).status).toBe(422);
    expect((await u.send('patch', `/api/meals/entries/${byAmount.id}`, { quantity: 10, count: 1 })).status).toBe(422);
    expect((await u.send('patch', `/api/meals/entries/${byAmount.id}`, { nutrition: { calories: 1 } })).status).toBe(422);
  });
});

describe('history stays meaningful', () => {
  it('does not change past entries when the food is edited later, and rescales from the original values', async () => {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    const entry = (await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 })).body.data.entry;

    const admin = await loginAdmin(app, await makeAdmin());
    await admin.agent.patch(`/api/admin/foods/${roti.id}`).set('X-CSRF-Token', admin.csrf)
      .send({ nutrition: { calories: 400, proteinG: 10, carbsG: 70, fatG: 12 } }).expect(200);

    expect((await dayOf(u)).body.data.totals.calories).toBe(300); // unchanged

    const edited = await u.send('patch', `/api/meals/entries/${entry.id}`, { quantity: 200 });
    expect(edited.body.data.entry.nutrition.calories).toBe(600); // 300 per 100 g, the value when it was logged
  });

  it('blocks deleting a logged food but allows unpublishing it', async () => {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 });

    const admin = await loginAdmin(app, await makeAdmin());
    const del = await admin.agent.delete(`/api/admin/foods/${roti.id}`).set('X-CSRF-Token', admin.csrf);
    expect(del.status).toBe(409);
    expect(del.body.code).toBe('FOOD_IN_USE');

    expect((await admin.agent.post(`/api/admin/foods/${roti.id}/unpublish`).set('X-CSRF-Token', admin.csrf)).status).toBe(200);
    expect((await dayOf(u)).body.data.totals.calories).toBe(300); // history intact
  });
});

describe('user data isolation', () => {
  it("never shows, edits or deletes another user's entries", async () => {
    const { roti } = await seedFoods();
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const entry = (await sarah.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 })).body.data.entry;

    const omarDay = (await dayOf(omar)).body.data;
    expect(omarDay.totals.entryCount).toBe(0);
    expect(omarDay.meals.lunch.entries).toEqual([]);

    expect((await omar.send('patch', `/api/meals/entries/${entry.id}`, { quantity: 1 })).status).toBe(404);
    expect((await omar.send('delete', `/api/meals/entries/${entry.id}`)).status).toBe(404);
    expect((await dayOf(sarah)).body.data.totals.calories).toBe(300);

    const summary = await omar.agent.get(`/api/meals/summary?from=${day(-3)}&to=${TODAY}`);
    expect(summary.body.data.days).toEqual([]);
  });
});

describe('targets and progress', () => {
  it('includes the target for that day with remaining and percent, and omits them without a target', async () => {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 500 }); // 1500 kcal

    expect((await dayOf(u)).body.data.progress).toBeNull(); // no target yet, nothing is invented

    await u.send('put', '/api/nutrition/targets/manual', { calories: 2000, proteinG: 100, carbsG: 250, fatG: 60 }).then((r) => expect(r.status).toBe(200));
    const { target, progress } = (await dayOf(u)).body.data;
    expect(target.calories).toBe(2000);
    expect(progress.remaining.calories).toBe(500);
    expect(progress.percent.calories).toBe(75);
  });
});

describe('summary range', () => {
  it('returns only days that have entries, with aggregated totals', async () => {
    const { roti } = await seedFoods();
    const u = await registerUser(app);
    await u.send('post', '/api/meals/entries', { date: day(-2), mealType: 'lunch', foodId: roti.id, quantity: 100 });
    await u.send('post', '/api/meals/entries', { date: day(-2), mealType: 'dinner', foodId: roti.id, quantity: 100 });
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 50 });

    const res = await u.agent.get(`/api/meals/summary?from=${day(-5)}&to=${TODAY}`);
    expect(res.status).toBe(200);
    expect(res.body.data.days).toEqual([
      { date: day(-2), calories: 600, proteinG: 18, carbsG: 112, fatG: 7, fiberG: 10, entryCount: 2 },
      { date: TODAY, calories: 150, proteinG: 4.5, carbsG: 28, fatG: 1.8, fiberG: 2.5, entryCount: 1 },
    ]);
  });

  it('validates the range', async () => {
    const u = await registerUser(app);
    expect((await u.agent.get(`/api/meals/summary?from=${TODAY}&to=${day(-1)}`)).status).toBe(422);
    expect((await u.agent.get(`/api/meals/summary?from=${day(-100)}&to=${TODAY}`)).status).toBe(422);
    expect((await u.agent.get('/api/meals/summary')).status).toBe(422);
  });
});

describe('recent foods (log again)', () => {
  it('lists each food once, newest first, with the portion used last time', async () => {
    const { roti, apple, draft } = await seedFoods();
    const u = await registerUser(app);
    const servingId = String(roti.servings[0]._id);
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'breakfast', foodId: roti.id, servingId, count: 2 });
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'snack', foodId: apple.id, quantity: 180 });
    await u.send('post', '/api/meals/entries', { date: TODAY, mealType: 'dinner', foodId: roti.id, servingId, count: 3 }); // roti again: newest portion wins

    const res = await u.agent.get('/api/meals/recent');
    expect(res.status).toBe(200);
    const items = res.body.data.items;
    expect(items.map((i) => i.name)).toEqual(['Roti', 'Apple']);
    expect(items[0]).toMatchObject({ foodId: roti.id, slug: 'roti', mealType: 'dinner', servingId, count: 3, label: '3 × 1 medium roti' });
    expect(items[1]).toMatchObject({ foodId: apple.id, quantity: 180, label: '180 g' });

    await Food.updateOne({ _id: apple._id }, { status: 'draft' });
    expect((await u.agent.get('/api/meals/recent')).body.data.items.map((i) => i.name)).toEqual(['Roti']); // unpublished foods are not offered
    expect((await u.agent.get('/api/meals/recent?limit=0')).status).toBe(422);
    expect(draft).toBeTruthy();
  });

  it('is private and needs a session', async () => {
    const { roti } = await seedFoods();
    expect((await request(app).get('/api/meals/recent')).status).toBe(401);
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    await sarah.send('post', '/api/meals/entries', { date: TODAY, mealType: 'lunch', foodId: roti.id, quantity: 100 });
    expect((await omar.agent.get('/api/meals/recent')).body.data.items).toEqual([]);
  });
});
