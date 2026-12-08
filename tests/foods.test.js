import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { clearDb, loginAdmin, makeAdmin, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

const nutrition = (calories, proteinG, carbsG, fatG, fiberG) => ({ calories, proteinG, carbsG, fatG, fiberG });

async function seedBasics() {
  const grains = await FoodCategory.create({ name: 'Grains & Breads', slug: 'grains-breads', sortOrder: 1 });
  const dairy = await FoodCategory.create({ name: 'Dairy & Eggs', slug: 'dairy-eggs', sortOrder: 2 });
  const make = (data) => Food.create({ cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, ...data });
  const roti = await make({ name: 'Roti', slug: 'roti', aliases: ['Chapati'], category: grains._id, nutrition: nutrition(300, 9, 56, 3.5, 5), dietTags: ['vegetarian', 'vegan'], servings: [{ label: '1 roti', amount: 40 }] });
  const rice = await make({ name: 'White rice', slug: 'white-rice', category: grains._id, nutrition: nutrition(130, 2.7, 28, 0.3, 0.4), dietTags: ['vegetarian'] });
  const paneer = await make({ name: 'Paneer', slug: 'paneer', category: dairy._id, nutrition: nutrition(290, 18, 3.5, 22, 0), dietTags: ['vegetarian'] });
  const draft = await make({ name: 'Secret draft food', slug: 'secret-draft', category: dairy._id, status: 'draft', nutrition: nutrition(100, 5, 10, 4, 1) });
  const pasta = await make({ name: 'Pasta', slug: 'pasta', category: grains._id, cuisine: 'international', nutrition: nutrition(158, 5.8, 31, 0.9, 1.8) });
  return { grains, dairy, roti, rice, paneer, draft, pasta };
}

const validFood = (category, over = {}) => ({
  name: 'Test Poha',
  category: String(category._id),
  cuisine: 'indian',
  nutrition: nutrition(130, 2.5, 25, 2.5, 1.5),
  servings: [{ label: '1 plate', amount: 150 }],
  dietTags: ['vegetarian'],
  ...over,
});

describe('public browsing', () => {
  it('lists only published foods and hides drafts', async () => {
    const { draft } = await seedBasics();
    const list = await request(app).get('/api/foods');
    expect(list.status).toBe(200);
    expect(list.body.data.map((f) => f.name)).not.toContain('Secret draft food');
    expect(list.body.pagination.total).toBe(4);
    expect((await request(app).get(`/api/foods/${draft.id}`)).status).toBe(404);
  });

  it('does not leak internal fields', async () => {
    const { roti } = await seedBasics();
    const res = await request(app).get(`/api/foods/${roti.id}`);
    const food = res.body.data.food;
    expect(food.name).toBe('Roti');
    expect(food.category.slug).toBe('grains-breads');
    for (const hidden of ['status', 'searchText', 'createdBy', 'updatedBy', '_id', '__v']) expect(food).not.toHaveProperty(hidden);
  });

  it('searches names and aliases, and treats special characters literally', async () => {
    await seedBasics();
    const alias = await request(app).get('/api/foods?q=chapati');
    expect(alias.body.data.map((f) => f.name)).toEqual(['Roti']);
    expect((await request(app).get('/api/foods?q=.*')).body.pagination.total).toBe(0);
    expect((await request(app).get('/api/foods?q=(')).status).toBe(200);
  });

  it('filters by category, cuisine and diet, and sorts', async () => {
    await seedBasics();
    const byCategory = await request(app).get('/api/foods?category=dairy-eggs');
    expect(byCategory.body.data.map((f) => f.name)).toEqual(['Paneer']);
    expect((await request(app).get('/api/foods?category=does-not-exist')).body.data).toEqual([]);

    const intl = await request(app).get('/api/foods?cuisine=international');
    expect(intl.body.data.map((f) => f.name)).toEqual(['Pasta']);

    const vegan = await request(app).get('/api/foods?diet=vegan');
    expect(vegan.body.data.map((f) => f.name)).toEqual(['Roti']);

    const sorted = await request(app).get('/api/foods?sort=calories_desc');
    expect(sorted.body.data.map((f) => f.name)).toEqual(['Roti', 'Paneer', 'Pasta', 'White rice']);
  });

  it('paginates and rejects bad query values', async () => {
    await seedBasics();
    const page = await request(app).get('/api/foods?limit=2&page=2');
    expect(page.body.data).toHaveLength(2);
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 2, total: 4, totalPages: 2 });
    expect((await request(app).get('/api/foods?limit=500')).status).toBe(422);
    expect((await request(app).get('/api/foods?diet=carnivore')).status).toBe(422);
    expect((await request(app).get('/api/foods?sort=drop_table')).status).toBe(422);
    expect((await request(app).get('/api/foods?$where=1')).status).toBe(422);
  });

  it('lists categories with counts of published foods only', async () => {
    await seedBasics();
    const res = await request(app).get('/api/food-categories');
    const dairy = res.body.data.find((c) => c.slug === 'dairy-eggs');
    expect(dairy.foodCount).toBe(1); // the draft is not counted
  });
});

describe('nutrition calculation', () => {
  it('scales by quantity and by servings', async () => {
    const { roti } = await seedBasics();
    const byQuantity = await request(app).get(`/api/foods/${roti.id}/nutrition?quantity=150`);
    expect(byQuantity.body.data.nutrition).toMatchObject({ calories: 450, proteinG: 13.5, carbsG: 84, quantity: 150, unit: 'g' });

    const servingId = String(roti.servings[0]._id);
    const byServing = await request(app).get(`/api/foods/${roti.id}/nutrition?servingId=${servingId}&count=2`);
    expect(byServing.body.data.nutrition.quantity).toBe(80);
    expect(byServing.body.data.nutrition.calories).toBe(240);
    expect(byServing.body.data.serving.label).toBe('1 roti');
  });

  it('validates the inputs', async () => {
    const { roti } = await seedBasics();
    const base = `/api/foods/${roti.id}/nutrition`;
    expect((await request(app).get(base)).status).toBe(422);
    expect((await request(app).get(`${base}?quantity=-5`)).status).toBe(422);
    expect((await request(app).get(`${base}?quantity=100&count=2`)).status).toBe(422);
    expect((await request(app).get(`${base}?servingId=${roti.id}&count=1`)).status).toBe(404); // not a serving of this food
    expect((await request(app).get('/api/foods/not-an-id/nutrition?quantity=100')).status).toBe(422);
  });
});

describe('admin food management', () => {
  it('requires permission and a CSRF token', async () => {
    const { grains } = await seedBasics();
    const workout = await loginAdmin(app, await makeAdmin({ role: ROLES.WORKOUT_ADMIN }));
    expect((await workout.agent.get('/api/admin/foods')).status).toBe(403);
    expect((await request(app).get('/api/admin/foods')).status).toBe(401);

    const nutritionAdmin = await loginAdmin(app, await makeAdmin());
    const noCsrf = await nutritionAdmin.agent.post('/api/admin/foods').send(validFood(grains));
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.code).toBe('CSRF_INVALID');
  });

  it('creates drafts, publishes, updates, unpublishes and deletes', async () => {
    const { grains } = await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const send = (method, url, body) => admin.agent[method](url).set('X-CSRF-Token', admin.csrf).send(body);

    const created = await send('post', '/api/admin/foods', validFood(grains));
    expect(created.status).toBe(201);
    expect(created.body.data.food.status).toBe('draft');
    expect(created.body.data.food.verified).toBe(false);
    const id = created.body.data.food.id;

    expect((await request(app).get(`/api/foods/${id}`)).status).toBe(404); // still a draft

    expect((await send('post', `/api/admin/foods/${id}/publish`)).status).toBe(200);
    expect((await request(app).get(`/api/foods/${id}`)).status).toBe(200);

    const updated = await send('patch', `/api/admin/foods/${id}`, { nutrition: nutrition(140, 3, 26, 2.7) });
    expect(updated.status).toBe(200);
    expect(updated.body.data.food.nutrition.calories).toBe(140);
    expect(updated.body.data.food.nutrition.fiberG).toBeUndefined(); // replaced, so fibre is now "unknown"

    expect((await send('post', `/api/admin/foods/${id}/unpublish`)).status).toBe(200);
    expect((await request(app).get(`/api/foods/${id}`)).status).toBe(404);

    expect((await send('delete', `/api/admin/foods/${id}`)).status).toBe(200);
    expect((await admin.agent.get(`/api/admin/foods/${id}`)).status).toBe(404);
  });

  it('lets an admin without the publish permission create but not publish', async () => {
    const { grains } = await seedBasics();
    const limited = await makeAdmin({ revokedPermissions: ['nutrition.publish'] });
    const session = await loginAdmin(app, limited);
    const created = await session.agent.post('/api/admin/foods').set('X-CSRF-Token', session.csrf).send(validFood(grains));
    expect(created.status).toBe(201);
    const publish = await session.agent.post(`/api/admin/foods/${created.body.data.food.id}/publish`).set('X-CSRF-Token', session.csrf);
    expect(publish.status).toBe(403);
  });

  it('shows drafts to admins in their list, with filters', async () => {
    await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const drafts = await admin.agent.get('/api/admin/foods?status=draft');
    expect(drafts.body.data.map((f) => f.name)).toEqual(['Secret draft food']);
    const all = await admin.agent.get('/api/admin/foods');
    expect(all.body.pagination.total).toBe(5);
  });

  it('rejects bad nutrition, fake verification, unknown fields and bad references', async () => {
    const { grains } = await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const create = (body) => admin.agent.post('/api/admin/foods').set('X-CSRF-Token', admin.csrf).send(body);

    const mismatch = await create(validFood(grains, { name: 'Bad one', nutrition: nutrition(50, 20, 30, 10) }));
    expect(mismatch.status).toBe(422);
    expect(JSON.stringify(mismatch.body.details)).toMatch(/do not match/);

    expect((await create(validFood(grains, { name: 'Too much', nutrition: nutrition(600, 60, 40, 20) }))).status).toBe(422);

    const fakeVerified = await create(validFood(grains, { name: 'Fake verified', verified: true, dataSource: { kind: 'sample' } }));
    expect(fakeVerified.status).toBe(422);

    expect((await create(validFood(grains, { name: 'Sneaky', status: 'published' }))).status).toBe(422); // cannot publish on create
    expect((await create(validFood(grains, { name: 'Bad id', category: 'nope' }))).status).toBe(422);
    const missingCategory = await create(validFood(grains, { name: 'Ghost category', category: '64b7f3c2a1b2c3d4e5f60718' }));
    expect(missingCategory.body.code).toBe('CATEGORY_NOT_FOUND');

    expect((await create(validFood(grains, { name: 'Roti' }))).status).toBe(409); // slug already used by the existing "Roti"
  });

  it('accepts verified foods that name a real source', async () => {
    const { grains } = await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const res = await admin.agent.post('/api/admin/foods').set('X-CSRF-Token', admin.csrf).send(
      validFood(grains, { name: 'Checked food', verified: true, dataSource: { kind: 'reference_database', notes: 'Copied from a reference table, page 12.' } })
    );
    expect(res.status).toBe(201);
    expect(res.body.data.food.verified).toBe(true);
  });

  it('writes audit entries for food actions', async () => {
    const { grains } = await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const created = await admin.agent.post('/api/admin/foods').set('X-CSRF-Token', admin.csrf).send(validFood(grains));
    await admin.agent.post(`/api/admin/foods/${created.body.data.food.id}/publish`).set('X-CSRF-Token', admin.csrf);

    const logs = await AuditLog.find({ action: { $in: ['food.create', 'food.publish'] } }).lean();
    expect(logs.map((l) => l.action).sort()).toEqual(['food.create', 'food.publish']);
    expect(logs[0].metadata.name).toBe('Test Poha');
  });
});

describe('admin food categories', () => {
  it('creates, blocks duplicates, and refuses to delete a category that still has foods', async () => {
    const { grains } = await seedBasics();
    const admin = await loginAdmin(app, await makeAdmin());
    const send = (method, url, body) => admin.agent[method](url).set('X-CSRF-Token', admin.csrf).send(body);

    const created = await send('post', '/api/admin/food-categories', { name: 'Snacks' });
    expect(created.status).toBe(201);
    expect(created.body.data.category.slug).toBe('snacks');
    expect((await send('post', '/api/admin/food-categories', { name: 'Snacks' })).status).toBe(409);

    const inUse = await send('delete', `/api/admin/food-categories/${grains.id}`);
    expect(inUse.status).toBe(409);
    expect(inUse.body.code).toBe('CATEGORY_IN_USE');

    expect((await send('delete', `/api/admin/food-categories/${created.body.data.category.id}`)).status).toBe(200);
  });

  it('is protected by permissions', async () => {
    const workout = await loginAdmin(app, await makeAdmin({ role: ROLES.WORKOUT_ADMIN }));
    expect((await workout.agent.get('/api/admin/food-categories')).status).toBe(403);
  });
});
