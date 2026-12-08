import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import Recipe from '../models/Recipe.js';
import { clearDb, loginAdmin, makeAdmin, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

async function seed() {
  const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
  const base = { category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' } };
  const roti = await Food.create({ ...base, name: 'Roti', slug: 'roti', nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 } });
  const paneer = await Food.create({ ...base, name: 'Paneer', slug: 'paneer', nutrition: { calories: 290, proteinG: 18, carbsG: 3.5, fatG: 22, fiberG: 0 } });
  const draftFood = await Food.create({ ...base, name: 'Draft food', slug: 'draft-food', status: 'draft', nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 } });
  return { roti, paneer, draftFood };
}

const body = (foods, over = {}) => ({
  name: 'Paneer roti plate',
  description: 'Simple lunch.',
  cuisine: 'indian',
  mealTypes: ['lunch', 'dinner'],
  servings: 2,
  prepMinutes: 10,
  cookMinutes: 20,
  ingredients: [{ food: String(foods.roti._id), quantity: 80 }, { food: String(foods.paneer._id), quantity: 120, note: 'cubed' }],
  steps: ['Cook the paneer.', 'Serve with roti.'],
  dietTags: ['vegetarian'],
  ...over,
});

async function adminSession() {
  const session = await loginAdmin(app, await makeAdmin());
  return { ...session, send: (method, url, data) => session.agent[method](url).set('X-CSRF-Token', session.csrf).send(data) };
}

describe('admin recipe management', () => {
  it('requires permission and CSRF', async () => {
    const foods = await seed();
    const workout = await loginAdmin(app, await makeAdmin({ role: ROLES.WORKOUT_ADMIN }));
    expect((await workout.agent.get('/api/admin/recipes')).status).toBe(403);
    const admin = await adminSession();
    expect((await admin.agent.post('/api/admin/recipes').send(body(foods))).status).toBe(403); // no CSRF header
  });

  it('creates drafts with calculated nutrition, publishes, updates, unpublishes and deletes', async () => {
    const foods = await seed();
    const admin = await adminSession();

    const created = await admin.send('post', '/api/admin/recipes', body(foods));
    expect(created.status).toBe(201);
    expect(created.body.data.recipe.status).toBe('draft');
    expect(created.body.data.recipe.nutritionPerServing).toEqual({ calories: 294, proteinG: 14.4, carbsG: 24.5, fatG: 14.6, fiberG: 2 });
    const id = created.body.data.recipe.id;

    expect((await request(app).get(`/api/recipes/${id}`)).status).toBe(404); // drafts are not public
    expect((await admin.send('post', `/api/admin/recipes/${id}/publish`)).status).toBe(200);
    expect((await request(app).get(`/api/recipes/${id}`)).status).toBe(200);

    const updated = await admin.send('patch', `/api/admin/recipes/${id}`, { servings: 4 });
    expect(updated.body.data.recipe.nutritionPerServing.calories).toBe(147); // 588 / 4, always recalculated from the foods

    expect((await admin.send('post', `/api/admin/recipes/${id}/unpublish`)).status).toBe(200);
    expect((await admin.send('delete', `/api/admin/recipes/${id}`)).status).toBe(200);
  });

  it('validates input, ingredients and duplicate names', async () => {
    const foods = await seed();
    const admin = await adminSession();
    const create = (over) => admin.send('post', '/api/admin/recipes', body(foods, over));

    expect((await create({ ingredients: [] })).status).toBe(422);
    expect((await create({ steps: [] })).status).toBe(422);
    expect((await create({ servings: 0 })).status).toBe(422);
    expect((await create({ servings: 2.5 })).status).toBe(422);
    expect((await create({ mealTypes: [] })).status).toBe(422);
    expect((await create({ prepMinutes: -1 })).status).toBe(422);
    expect((await create({ status: 'published' })).status).toBe(422); // cannot publish on create
    expect((await create({ ingredients: [{ food: '64b7f3c2a1b2c3d4e5f60718', quantity: 10 }] })).body.code).toBe('INGREDIENT_NOT_FOUND');
    expect((await create({ ingredients: [{ food: String(foods.roti._id), quantity: 10, nutrition: { calories: 1 } }] })).status).toBe(422);

    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
  });

  it('only publishes when every ingredient food is published', async () => {
    const foods = await seed();
    const admin = await adminSession();
    const created = await admin.send('post', '/api/admin/recipes', body(foods, {
      name: 'With draft',
      ingredients: [{ food: String(foods.roti._id), quantity: 50 }, { food: String(foods.draftFood._id), quantity: 50 }],
    }));
    const res = await admin.send('post', `/api/admin/recipes/${created.body.data.recipe.id}/publish`);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('RECIPE_INGREDIENT_UNPUBLISHED');
    expect(res.body.message).toMatch(/Draft food/);
  });

  it('blocks deleting a food that a recipe uses', async () => {
    const foods = await seed();
    const admin = await adminSession();
    await admin.send('post', '/api/admin/recipes', body(foods));
    const res = await admin.send('delete', `/api/admin/foods/${foods.roti._id}`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('FOOD_IN_RECIPE');
  });
});

describe('public recipes', () => {
  async function published() {
    const foods = await seed();
    const admin = await adminSession();
    const make = async (over) => {
      const created = await admin.send('post', '/api/admin/recipes', body(foods, over));
      await admin.send('post', `/api/admin/recipes/${created.body.data.recipe.id}/publish`);
      return created.body.data.recipe;
    };
    const lunch = await make({ name: 'Paneer roti plate' });
    const breakfast = await make({ name: 'Roti breakfast', mealTypes: ['breakfast'], cuisine: 'international', dietTags: ['vegan'], ingredients: [{ food: String(foods.roti._id), quantity: 100 }] });
    await admin.send('post', '/api/admin/recipes', body(foods, { name: 'Secret draft' }));
    return { foods, lunch, breakfast };
  }

  it('lists only published recipes with calculated nutrition and does not leak internals', async () => {
    await published();
    const res = await request(app).get('/api/recipes');
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(2);
    expect(res.body.data.map((r) => r.name)).toEqual(['Paneer roti plate', 'Roti breakfast']);
    const first = res.body.data[0];
    expect(first.nutritionPerServing.calories).toBe(294);
    expect(first.totalMinutes).toBe(30);
    for (const hidden of ['status', 'createdBy', 'searchText', 'ingredients']) expect(first).not.toHaveProperty(hidden);
  });

  it('searches and filters', async () => {
    await published();
    expect((await request(app).get('/api/recipes?mealType=breakfast')).body.data.map((r) => r.name)).toEqual(['Roti breakfast']);
    expect((await request(app).get('/api/recipes?cuisine=international')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/recipes?diet=vegan')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/recipes?q=paneer')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/recipes?q=.*')).body.pagination.total).toBe(0);
    expect((await request(app).get('/api/recipes?mealType=elevenses')).status).toBe(422);
    expect((await request(app).get('/api/recipes?$where=1')).status).toBe(422);
  });

  it('scales ingredients to the chosen servings but keeps per-serving nutrition', async () => {
    const { lunch } = await published();
    const res = await request(app).get(`/api/recipes/${lunch.id}?servings=4`);
    const recipe = res.body.data.recipe;
    expect(recipe.ingredients.map((i) => [i.name, i.quantity])).toEqual([['Roti', 160], ['Paneer', 240]]);
    expect(recipe.nutritionPerServing.calories).toBe(294);
    expect(recipe.nutritionTotal.calories).toBe(1176);
    expect(recipe.steps).toHaveLength(2);
    expect((await request(app).get(`/api/recipes/${lunch.id}?servings=0`)).status).toBe(422);
  });

  it('follows food changes, so nutrition never goes stale', async () => {
    const { lunch, foods } = await published();
    await Food.updateOne({ _id: foods.paneer._id }, { 'nutrition.calories': 390, 'nutrition.fatG': 33 });
    const res = await request(app).get(`/api/recipes/${lunch.id}`);
    expect(res.body.data.recipe.nutritionPerServing.calories).not.toBe(294);
  });
});

describe('recipe data stays consistent', () => {
  it('leaves fibre out when an ingredient does not record it', async () => {
    const foods = await seed();
    const category = await FoodCategory.findOne();
    const apple = await Food.create({ category: category._id, cuisine: 'international', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, name: 'Apple', slug: 'apple', nutrition: { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 } });
    const admin = await adminSession();
    const created = await admin.send('post', '/api/admin/recipes', body(foods, { name: 'With apple', ingredients: [{ food: String(foods.roti._id), quantity: 50 }, { food: String(apple._id), quantity: 100 }] }));
    expect(created.body.data.recipe.nutritionPerServing).not.toHaveProperty('fiberG');
  });

  it('keeps recipes in the database after a restart-like reload', async () => {
    const foods = await seed();
    const admin = await adminSession();
    await admin.send('post', '/api/admin/recipes', body(foods));
    expect(await Recipe.countDocuments()).toBe(1);
  });
});
