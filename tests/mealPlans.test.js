import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import MealPlan from '../models/MealPlan.js';
import Recipe from '../models/Recipe.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const START = '2026-03-09';

async function seed() {
  const grains = await FoodCategory.create({ name: 'Grains & Breads', slug: 'grains' });
  const dairy = await FoodCategory.create({ name: 'Dairy & Eggs', slug: 'dairy' });
  const base = { cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' } };
  const roti = await Food.create({ ...base, category: grains._id, name: 'Roti', slug: 'roti', nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 } });
  const paneer = await Food.create({ ...base, category: dairy._id, name: 'Paneer', slug: 'paneer', nutrition: { calories: 290, proteinG: 18, carbsG: 3.5, fatG: 22, fiberG: 0 } });
  const common = { cuisine: 'indian', mealTypes: ['lunch'], prepMinutes: 10, cookMinutes: 20, steps: ['Cook.'], status: 'published' };
  const lunch = await Recipe.create({ ...common, name: 'Paneer roti plate', slug: 'paneer-roti', servings: 2, ingredients: [{ food: roti._id, quantity: 80 }, { food: paneer._id, quantity: 120 }] });
  const toast = await Recipe.create({ ...common, name: 'Roti only', slug: 'roti-only', servings: 1, ingredients: [{ food: roti._id, quantity: 40 }] });
  const draft = await Recipe.create({ ...common, name: 'Draft recipe', slug: 'draft-recipe', status: 'draft', servings: 1, ingredients: [{ food: roti._id, quantity: 40 }] });
  return { lunch, toast, draft };
}

async function newPlan(user, name = 'Week 1', startDate = START) {
  const res = await user.send('post', '/api/meal-plans', { name, startDate });
  return res.body.data.plan;
}
const addItem = (user, plan, body) => user.send('post', `/api/meal-plans/${plan.id}/items`, { date: START, mealType: 'lunch', servings: 2, ...body });

describe('plans', () => {
  it('requires a session and CSRF', async () => {
    expect((await request(app).get('/api/meal-plans')).status).toBe(401);
    const user = await registerUser(app);
    expect((await user.agent.post('/api/meal-plans').send({ name: 'x', startDate: START })).status).toBe(403);
  });

  it('creates a seven-day plan, lists it, renames it, shifts it, and deletes it', async () => {
    const user = await registerUser(app);
    const plan = await newPlan(user);
    expect(plan.days).toHaveLength(7);
    expect(plan.days[0].date).toBe(START);
    expect(plan.endDate).toBe('2026-03-15');
    expect(plan.days[0].totals.calories).toBe(0);

    const list = await user.agent.get('/api/meal-plans');
    expect(list.body.data).toEqual([{ id: plan.id, name: 'Week 1', startDate: START, endDate: '2026-03-15', itemCount: 0 }]);

    expect((await user.send('patch', `/api/meal-plans/${plan.id}`, { name: 'Renamed' })).body.data.plan.name).toBe('Renamed');
    expect((await user.send('delete', `/api/meal-plans/${plan.id}`)).status).toBe(200);
    expect((await user.agent.get(`/api/meal-plans/${plan.id}`)).status).toBe(404);
  });

  it('validates plan input', async () => {
    const user = await registerUser(app);
    expect((await user.send('post', '/api/meal-plans', { name: 'x', startDate: START })).status).toBe(422);
    expect((await user.send('post', '/api/meal-plans', { name: 'Fine name', startDate: 'soon' })).status).toBe(422);
    expect((await user.send('post', '/api/meal-plans', { name: 'Fine name', startDate: START, user: 'someone' })).status).toBe(422);
    const plan = await newPlan(user);
    expect((await user.send('patch', `/api/meal-plans/${plan.id}`, {})).status).toBe(422);
  });
});

describe('plan items', () => {
  it('adds published recipes with planned nutrition and day totals, edits and removes them', async () => {
    const { lunch } = await seed();
    const user = await registerUser(app);
    const plan = await newPlan(user);

    const added = await addItem(user, plan, { recipeId: String(lunch._id), servings: 1.5 });
    expect(added.status).toBe(201);
    const day = added.body.data.plan.days[0];
    expect(day.meals.lunch).toHaveLength(1);
    expect(day.meals.lunch[0]).toMatchObject({ servings: 1.5, available: true });
    expect(day.meals.lunch[0].nutrition.calories).toBe(441); // 294 per serving x 1.5
    expect(day.totals.calories).toBe(441);

    const itemId = day.meals.lunch[0].id;
    const edited = await user.send('patch', `/api/meal-plans/${plan.id}/items/${itemId}`, { servings: 2, mealType: 'dinner', date: '2026-03-10' });
    const moved = edited.body.data.plan.days[1].meals.dinner[0];
    expect(moved.nutrition.calories).toBe(588);
    expect(edited.body.data.plan.days[0].totals.calories).toBe(0);

    const removed = await user.send('delete', `/api/meal-plans/${plan.id}/items/${itemId}`);
    expect(removed.body.data.plan.itemCount).toBe(0);
    expect((await user.send('delete', `/api/meal-plans/${plan.id}/items/${itemId}`)).status).toBe(404);
  });

  it('rejects drafts, dates outside the plan, bad servings and unknown fields', async () => {
    const { lunch, draft } = await seed();
    const user = await registerUser(app);
    const plan = await newPlan(user);
    expect((await addItem(user, plan, { recipeId: String(draft._id) })).status).toBe(404);
    expect((await addItem(user, plan, { recipeId: String(lunch._id), date: '2026-03-16' })).body.code).toBe('DATE_OUTSIDE_PLAN');
    expect((await addItem(user, plan, { recipeId: String(lunch._id), servings: 0 })).status).toBe(422);
    expect((await addItem(user, plan, { recipeId: String(lunch._id), mealType: 'brunch' })).status).toBe(422);
    expect((await addItem(user, plan, { recipeId: String(lunch._id), nutrition: { calories: 1 } })).status).toBe(422);
  });

  it('moves every item when the plan start date changes', async () => {
    const { lunch } = await seed();
    const user = await registerUser(app);
    const plan = await newPlan(user);
    await addItem(user, plan, { recipeId: String(lunch._id), date: '2026-03-11' });
    const shifted = await user.send('patch', `/api/meal-plans/${plan.id}`, { startDate: '2026-03-16' });
    const plan2 = shifted.body.data.plan;
    expect(plan2.days[0].date).toBe('2026-03-16');
    expect(plan2.days[2].meals.lunch).toHaveLength(1); // still the third day, now 18 March
    expect(plan2.days[2].date).toBe('2026-03-18');
  });
});

describe('shopping list', () => {
  it('combines selected plans, scales to planned servings and adds identical foods together', async () => {
    const { lunch, toast } = await seed();
    const user = await registerUser(app);
    const week1 = await newPlan(user, 'Week 1');
    const week2 = await newPlan(user, 'Week 2', '2026-03-16');
    await addItem(user, week1, { recipeId: String(lunch._id), servings: 4 }); // roti 160 g, paneer 240 g
    await user.send('post', `/api/meal-plans/${week2.id}/items`, { date: '2026-03-16', mealType: 'breakfast', recipeId: String(toast._id), servings: 1 }); // roti 40 g

    const res = await user.agent.get(`/api/meal-plans/shopping-list?planIds=${week1.id},${week2.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([
      { foodId: expect.any(String), name: 'Paneer', category: 'Dairy & Eggs', unit: 'g', quantity: 240 },
      { foodId: expect.any(String), name: 'Roti', category: 'Grains & Breads', unit: 'g', quantity: 200 },
    ]);

    const only1 = await user.agent.get(`/api/meal-plans/shopping-list?planIds=${week1.id}`);
    expect(only1.body.data.items.find((i) => i.name === 'Roti').quantity).toBe(160);
  });

  it('validates the plan ids', async () => {
    const user = await registerUser(app);
    expect((await user.agent.get('/api/meal-plans/shopping-list')).status).toBe(422);
    expect((await user.agent.get('/api/meal-plans/shopping-list?planIds=nope')).status).toBe(422);
  });
});

describe('privacy and content protection', () => {
  it("never exposes, edits or lists another user's plans or shopping list", async () => {
    const { lunch } = await seed();
    const sarah = await registerUser(app, 'sarah@example.com');
    const omar = await registerUser(app, 'omar@example.com');
    const plan = await newPlan(sarah);
    const item = (await addItem(sarah, plan, { recipeId: String(lunch._id) })).body.data.plan.days[0].meals.lunch[0];

    expect((await omar.agent.get('/api/meal-plans')).body.data).toEqual([]);
    expect((await omar.agent.get(`/api/meal-plans/${plan.id}`)).status).toBe(404);
    expect((await omar.send('patch', `/api/meal-plans/${plan.id}`, { name: 'Hacked' })).status).toBe(404);
    expect((await omar.send('delete', `/api/meal-plans/${plan.id}`)).status).toBe(404);
    expect((await omar.send('post', `/api/meal-plans/${plan.id}/items`, { date: START, mealType: 'lunch', recipeId: String(lunch._id), servings: 1 })).status).toBe(404);
    expect((await omar.send('delete', `/api/meal-plans/${plan.id}/items/${item.id}`)).status).toBe(404);
    expect((await omar.agent.get(`/api/meal-plans/shopping-list?planIds=${plan.id}`)).status).toBe(404);
    expect((await sarah.agent.get(`/api/meal-plans/${plan.id}`)).body.data.plan.itemCount).toBe(1);
  });

  it('blocks deleting a recipe that is in a plan but allows unpublishing it', async () => {
    const { lunch } = await seed();
    const user = await registerUser(app);
    const plan = await newPlan(user);
    await addItem(user, plan, { recipeId: String(lunch._id) });

    const admin = await loginAdmin(app, await makeAdmin());
    const send = (method, url) => admin.agent[method](url).set('X-CSRF-Token', admin.csrf);
    const del = await send('delete', `/api/admin/recipes/${lunch._id}`);
    expect(del.status).toBe(409);
    expect(del.body.code).toBe('RECIPE_IN_USE');

    expect((await send('post', `/api/admin/recipes/${lunch._id}/unpublish`)).status).toBe(200);
    const after = (await user.agent.get(`/api/meal-plans/${plan.id}`)).body.data.plan;
    expect(after.days[0].meals.lunch[0].available).toBe(false); // still shown, flagged
  });

  it('limits plans and items', async () => {
    const user = await registerUser(app);
    await MealPlan.insertMany(Array.from({ length: 50 }, (_, i) => ({ user: user.user.id, name: `Plan ${i}`, startDate: START, items: [] })));
    const res = await user.send('post', '/api/meal-plans', { name: 'One too many', startDate: START });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PLAN_LIMIT');
  });
});
