import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The real service talks to Cloudinary. Tests replace it so nothing leaves the machine.
const uploaded = [];
const deleted = [];
vi.mock('../services/imageService.js', () => ({
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  imagesConfigured: () => true,
  checkImageService: async () => ({ configured: true, working: true, reason: null }),
  detectImageType: () => 'jpeg',
  uploadImage: async (buffer, { folder }) => {
    const id = `nutrisync/${folder}/pic${uploaded.length + 1}`;
    uploaded.push(id);
    return { url: `https://res.cloudinary.com/demo/image/upload/v1/${id}.jpg`, publicId: id, width: 1600, height: 900 };
  },
  deleteImage: async (id) => { if (id) deleted.push(id); },
}));

const { createApp } = await import('../app.js');
const { ROLES } = await import('../config/permissions.js');
const { default: AuditLog } = await import('../models/AuditLog.js');
const { default: ContentItem } = await import('../models/ContentItem.js');
const { default: Food } = await import('../models/Food.js');
const { default: FoodCategory } = await import('../models/FoodCategory.js');
const { clearDb, loginAdmin, makeAdmin, startDb, stopDb } = await import('./helpers.js');

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => { await clearDb(); uploaded.length = 0; deleted.length = 0; });

async function admin(role = ROLES.SUPER_ADMIN) {
  const s = await loginAdmin(app, await makeAdmin({ role }));
  const file = (url) => s.agent.put(url).set('X-CSRF-Token', s.csrf).attach('image', Buffer.from('fake-jpeg-bytes-here'), { filename: 'hero.jpg', contentType: 'image/jpeg' });
  const send = (method, url, body) => { const r = s.agent[method](url).set('X-CSRF-Token', s.csrf); return body === undefined ? r : r.send(body); };
  return { ...s, file, send };
}

async function makeFood() {
  const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
  return Food.create({ category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, name: 'Roti', slug: 'roti', nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 } });
}

describe('food pictures', () => {
  it('need sign-in and the permission for that kind of item', async () => {
    const food = await makeFood();
    expect((await request(app).put(`/api/admin/images/food/${food._id}`)).status).toBe(401);
    const workout = await admin(ROLES.WORKOUT_ADMIN); // has workouts.*, not nutrition.update
    expect((await workout.file(`/api/admin/images/food/${food._id}`)).status).toBe(403);
    expect(uploaded).toHaveLength(0);
  });

  it('upload, appear on the public food, replace (deleting the old one) and remove', async () => {
    const food = await makeFood();
    const a = await admin();
    const first = await a.file(`/api/admin/images/food/${food._id}`);
    expect(first.status).toBe(200);
    const pub = await request(app).get(`/api/foods/${food._id}`);
    expect(pub.body.data.food.image).toBe(first.body.data.image.url);
    expect((await a.file(`/api/admin/images/food/${food._id}`)).status).toBe(200);
    expect(deleted).toEqual([uploaded[0]]);
    expect((await a.send('delete', `/api/admin/images/food/${food._id}`)).status).toBe(200);
    expect((await Food.findById(food._id)).image).toBeUndefined();
    expect(deleted).toEqual([uploaded[0], uploaded[1]]);
  });

  it('are deleted from the image service when the food is deleted, and unknown kinds are refused', async () => {
    const food = await makeFood();
    const a = await admin();
    await a.file(`/api/admin/images/food/${food._id}`);
    expect((await a.file(`/api/admin/images/banana/${food._id}`)).status).toBe(404);
    expect((await a.send('delete', `/api/admin/foods/${food._id}`)).status).toBe(200);
    expect(deleted).toContain(uploaded[0]);
  });
});

const hero = { type: 'hero', title: 'Healthy food, better habits', body: 'Simple plans.', slot: 'landing', linkUrl: '/register', linkLabel: 'Create an account' };

describe('hero banner pictures', () => {
  it('need sign-in and the content permission', async () => {
    const a = await admin();
    const id = (await a.send('post', '/api/admin/content', hero)).body.data.item.id;
    expect((await request(app).put(`/api/admin/images/content/${id}`)).status).toBe(401);
    const viewer = await admin(ROLES.NUTRITION_ADMIN); // content.view only
    expect((await viewer.file(`/api/admin/images/content/${id}`)).status).toBe(403);
    expect(uploaded).toHaveLength(0);
  });

  it('upload, show on the public hero, replace (deleting the old one) and remove', async () => {
    const a = await admin();
    const id = (await a.send('post', '/api/admin/content', hero)).body.data.item.id;
    expect((await request(app).get('/api/content')).body.data.hero).toEqual({}); // still a draft

    const first = await a.file(`/api/admin/images/content/${id}`);
    expect(first.status).toBe(200);
    await a.send('post', `/api/admin/content/${id}/publish`);
    const pub = (await request(app).get('/api/content')).body.data;
    expect(pub.hero.landing.image).toBe(first.body.data.image.url);
    expect(pub.hero.landing.link).toEqual({ url: '/register', label: 'Create an account' });

    expect((await a.file(`/api/admin/images/content/${id}`)).status).toBe(200);
    expect(deleted).toEqual([uploaded[0]]);
    expect((await a.send('delete', `/api/admin/images/content/${id}`)).status).toBe(200);
    expect((await ContentItem.findById(id)).image).toBeUndefined();
    expect(deleted).toEqual([uploaded[0], uploaded[1]]);
    const actions = (await AuditLog.find().lean()).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['image.update', 'image.delete']));
  });

  it('are one hero per place, and deleting the hero deletes its picture', async () => {
    const a = await admin();
    const id = (await a.send('post', '/api/admin/content', hero)).body.data.item.id;
    expect((await a.send('post', '/api/admin/content', hero)).body.code).toBe('HERO_EXISTS');
    expect((await a.send('post', '/api/admin/content', { ...hero, slot: 'footer' })).status).toBe(422);
    await a.file(`/api/admin/images/content/${id}`);
    expect((await a.send('delete', `/api/admin/content/${id}`)).status).toBe(200);
    expect(deleted).toContain(uploaded[0]);
  });

  it('are refused for content that does not use a picture, other kinds, bad ids and missing files', async () => {
    const a = await admin();
    const faq = (await a.send('post', '/api/admin/content', { type: 'faq', title: 'Free?', body: 'Yes.' })).body.data.item;
    const res = await a.file(`/api/admin/images/content/${faq.id}`);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('IMAGE_NOT_USED');
    const announcement = (await a.send('post', '/api/admin/content', { type: 'announcement', title: 'News', body: 'Hello' })).body.data.item;
    expect((await a.file(`/api/admin/images/content/${announcement.id}`)).status).toBe(422);
        expect((await a.file('/api/admin/images/content/not-an-id')).status).toBe(422);
    const heroId = (await a.send('post', '/api/admin/content', hero)).body.data.item.id;
    expect((await a.send('put', `/api/admin/images/content/${heroId}`)).status).toBe(422); // no file sent
  });

  it('reports whether uploads are set up', async () => {
    const a = await admin();
    expect((await a.agent.get('/api/admin/images/status')).body.data.configured).toBe(true);
  });
});
