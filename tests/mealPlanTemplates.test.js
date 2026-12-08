import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import MealPlan from '../models/MealPlan.js';
import Recipe from '../models/Recipe.js';
import { clearSettingsCache } from '../services/settingsService.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => { await clearDb(); clearSettingsCache(); });

async function seed() {
  const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
  const roti = await Food.create({ category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, name: 'Roti', slug: 'roti', nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 } });
  const common = { cuisine: 'indian', mealTypes: ['lunch'], prepMinutes: 10, cookMinutes: 20, steps: ['Cook.'], servings: 1, ingredients: [{ food: roti._id, quantity: 100 }] };
  const lunch = await Recipe.create({ ...common, name: 'Roti lunch', slug: 'roti-lunch', status: 'published' });
  const dinner = await Recipe.create({ ...common, name: 'Roti dinner', slug: 'roti-dinner', status: 'published' });
  const draft = await Recipe.create({ ...common, name: 'Draft recipe', slug: 'draft-recipe', status: 'draft' });
  return { lunch, dinner, draft };
}

async function admin(role = ROLES.NUTRITION_ADMIN) {
  const s = await loginAdmin(app, await makeAdmin({ role }));
  return { ...s, send: (method, url, body) => { const r = s.agent[method](url).set('X-CSRF-Token', s.csrf); return body === undefined ? r : r.send(body); } };
}

const body = (recipes) => ({
  name: 'Balanced week', description: 'Simple vegetarian week.', dietTags: ['vegetarian'],
  items: [
    { day: 1, mealType: 'lunch', recipeId: String(recipes.lunch._id), servings: 1 },
    { day: 1, mealType: 'dinner', recipeId: String(recipes.dinner._id), servings: 2 },
    { day: 3, mealType: 'lunch', recipeId: String(recipes.lunch._id), servings: 1 },
  ],
});

describe('admin meal plan templates', () => {
  it('needs nutrition permissions, creates drafts, and rejects bad input', async () => {
    const recipes = await seed();
    expect((await request(app).get('/api/admin/meal-plan-templates')).status).toBe(401);
    const workout = await admin(ROLES.WORKOUT_ADMIN);
    expect((await workout.agent.get('/api/admin/meal-plan-templates')).status).toBe(403);

    const a = await admin();
    const created = await a.send('post', '/api/admin/meal-plan-templates', body(recipes));
    expect(created.status).toBe(201);
    expect(created.body.data.template.status).toBe('draft');
    expect(created.body.data.template.averageDailyCalories).toBeGreaterThan(0);
    expect((await a.send('post', '/api/admin/meal-plan-templates', body(recipes))).body.code).toBe('TEMPLATE_EXISTS');

    const bad = async (patch) => (await a.send('post', '/api/admin/meal-plan-templates', { ...body(recipes), name: `X ${Math.random()}`, ...patch })).status;
    expect(await bad({ items: [{ day: 8, mealType: 'lunch', recipeId: String(recipes.lunch._id), servings: 1 }] })).toBe(422);
    expect(await bad({ items: [{ day: 1, mealType: 'brunch', recipeId: String(recipes.lunch._id), servings: 1 }] })).toBe(422);
    expect(await bad({ items: [{ day: 1, mealType: 'lunch', recipeId: '507f1f77bcf86cd799439011', servings: 1 }] })).toBe(422);
    expect(await bad({ items: [body(recipes).items[0], body(recipes).items[0]] })).toBe(422); // duplicate
    expect(await bad({ status: 'published' })).toBe(422); // mass assignment
  });

  it('publishes only complete templates with published recipes, and audits', async () => {
    const recipes = await seed();
    const a = await admin();
    const empty = (await a.send('post', '/api/admin/meal-plan-templates', { name: 'Empty one' })).body.data.template;
    expect((await a.send('post', `/api/admin/meal-plan-templates/${empty.id}/publish`)).body.code).toBe('TEMPLATE_EMPTY');

    const withDraft = (await a.send('post', '/api/admin/meal-plan-templates', { ...body(recipes), name: 'Has draft', items: [{ day: 1, mealType: 'lunch', recipeId: String(recipes.draft._id), servings: 1 }] })).body.data.template;
    const blocked = await a.send('post', `/api/admin/meal-plan-templates/${withDraft.id}/publish`);
    expect(blocked.status).toBe(422);
    expect(blocked.body.code).toBe('TEMPLATE_RECIPE_UNPUBLISHED');

    const good = (await a.send('post', '/api/admin/meal-plan-templates', body(recipes))).body.data.template;
    expect((await a.send('post', `/api/admin/meal-plan-templates/${good.id}/publish`)).body.data.template.status).toBe('published');
    // a live template cannot be edited to use a draft recipe
    const edit = await a.send('patch', `/api/admin/meal-plan-templates/${good.id}`, { items: [{ day: 1, mealType: 'lunch', recipeId: String(recipes.draft._id), servings: 1 }] });
    expect(edit.status).toBe(422);
    expect((await a.send('post', `/api/admin/meal-plan-templates/${good.id}/unpublish`)).body.data.template.status).toBe('draft');
    expect((await a.send('delete', `/api/admin/meal-plan-templates/${good.id}`)).status).toBe(200);
    const actions = (await AuditLog.find().lean()).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['mealPlanTemplate.create', 'mealPlanTemplate.publish', 'mealPlanTemplate.unpublish', 'mealPlanTemplate.delete']));
  });

  it('stops a recipe in a template from being deleted', async () => {
    const recipes = await seed();
    const a = await admin();
    await a.send('post', '/api/admin/meal-plan-templates', body(recipes));
    const res = await a.send('delete', `/api/admin/recipes/${recipes.lunch._id}`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('RECIPE_IN_USE');
  });
});

describe('public templates and copying', () => {
  async function publishedTemplate() {
    const recipes = await seed();
    const a = await admin();
    const t = (await a.send('post', '/api/admin/meal-plan-templates', body(recipes))).body.data.template;
    await a.send('post', `/api/admin/meal-plan-templates/${t.id}/publish`);
    const draft = (await a.send('post', '/api/admin/meal-plan-templates', { name: 'Hidden draft', items: [] })).body.data.template;
    return { recipes, a, t, draft };
  }

  it('lists and shows only published templates, without sign-in', async () => {
    const { t, draft } = await publishedTemplate();
    const list = await request(app).get('/api/meal-plan-templates');
    expect(list.status).toBe(200);
    expect(list.body.data.map((x) => x.name)).toEqual(['Balanced week']);
    const one = await request(app).get(`/api/meal-plan-templates/${t.id}`);
    expect(one.body.data.template.days).toHaveLength(7);
    expect(one.body.data.template.days[0].meals.dinner[0].servings).toBe(2);
    expect((await request(app).get(`/api/meal-plan-templates/${draft.id}`)).status).toBe(404);
    expect((await request(app).get('/api/meal-plan-templates?diet=vegan')).body.data).toHaveLength(0);
  });

  it('copies into the user\'s own plan with real dates, and later changes do not touch the copy', async () => {
    const { t, a } = await publishedTemplate();
    const user = await registerUser(app);
    expect((await request(app).post('/api/meal-plans/from-template').send({ templateId: t.id, startDate: '2026-03-09' })).status).toBe(401);

    const res = await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: '2026-03-09' });
    expect(res.status).toBe(201);
    expect(res.body.data.skipped).toBe(0);
    const plan = res.body.data.plan;
    expect(plan.name).toBe('Balanced week');
    expect(plan.itemCount).toBe(3);
    expect(plan.days[0].date).toBe('2026-03-09');
    expect(plan.days[2].meals.lunch).toHaveLength(1); // day 3 -> 2026-03-11

    await a.send('delete', `/api/admin/meal-plan-templates/${t.id}`);
    expect((await user.agent.get(`/api/meal-plans/${plan.id}`)).body.data.plan.itemCount).toBe(3);
    expect((await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: '2026-03-09' })).status).toBe(404);
  });

  it('skips recipes that are no longer published and says how many', async () => {
    const { recipes, t } = await publishedTemplate();
    await Recipe.updateOne({ _id: recipes.dinner._id }, { status: 'draft' });
    const user = await registerUser(app);
    const res = await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: '2026-03-09', name: 'My week' });
    expect(res.status).toBe(201);
    expect(res.body.data.skipped).toBe(1);
    expect(res.body.data.plan.name).toBe('My week');
    expect(res.body.data.plan.itemCount).toBe(2);
  });

  it('rejects unknown fields and bad dates, and never lets one user see another\'s copy', async () => {
    const { t } = await publishedTemplate();
    const user = await registerUser(app, 'a@example.com');
    const other = await registerUser(app, 'b@example.com');
    expect((await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: 'tomorrow' })).status).toBe(422);
    expect((await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: '2026-03-09', user: 'x' })).status).toBe(422);
    const mine = (await user.send('post', '/api/meal-plans/from-template', { templateId: t.id, startDate: '2026-03-09' })).body.data.plan;
    expect((await other.agent.get(`/api/meal-plans/${mine.id}`)).status).toBe(404);
    expect(await MealPlan.countDocuments()).toBe(1);
  });
});
