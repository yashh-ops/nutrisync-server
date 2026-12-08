import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import ContentItem from '../models/ContentItem.js';
import { liveFilter } from '../services/contentService.js';
import { isSafeLink } from '../validators/contentValidators.js';
import { clearDb, loginAdmin, makeAdmin, startDb, stopDb } from './helpers.js';

describe('link rules (pure)', () => {
  it('accepts site paths and https links only', () => {
    for (const ok of ['/foods', '/foods?q=dal#top', 'https://example.com/a?b=1']) expect(isSafeLink(ok)).toBe(true);
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'http://example.com', '//evil.com', 'foods', 'https://', '/a b']) expect(isSafeLink(bad)).toBe(false);
  });
  it('builds a live-window filter', () => {
    expect(liveFilter().status).toBe('published');
  });
});

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

async function editor(role = ROLES.SUPER_ADMIN, extra = {}) {
  const s = await loginAdmin(app, await makeAdmin({ role, ...extra }));
  const send = (method, url, body) => {
    const r = s.agent[method](url).set('X-CSRF-Token', s.csrf);
    return body === undefined ? r : r.send(body);
  };
  return { ...s, send };
}

const faq = { type: 'faq', title: 'Is it free?', body: 'Yes, for now.' };

describe('admin content API', () => {
  it('needs sign-in and the right permissions', async () => {
    expect((await request(app).get('/api/admin/content')).status).toBe(401);
    const viewer = await editor(ROLES.NUTRITION_ADMIN); // content.view only
    expect((await viewer.agent.get('/api/admin/content')).status).toBe(200);
    expect((await viewer.send('post', '/api/admin/content', faq)).status).toBe(403);
    const writer = await editor(ROLES.NUTRITION_ADMIN, { grantedPermissions: ['content.update'] });
    const created = await writer.send('post', '/api/admin/content', faq);
    expect(created.status).toBe(201);
    expect(created.body.data.item.status).toBe('draft');
    expect((await writer.send('post', `/api/admin/content/${created.body.data.item.id}/publish`)).status).toBe(403);
  });

  it('rejects markup, bad links, unknown fields and rule violations', async () => {
    const a = await editor();
    const bad = async (body) => (await a.send('post', '/api/admin/content', body)).status;
    expect(await bad({ ...faq, title: '<script>alert(1)</script>' })).toBe(422);
    expect(await bad({ ...faq, body: '' })).toBe(422);
    expect(await bad({ type: 'nav', title: 'Foods', slot: 'header' })).toBe(422); // link required
    expect(await bad({ type: 'nav', title: 'Foods', slot: 'header', linkUrl: 'javascript:alert(1)' })).toBe(422);
    expect(await bad({ type: 'nav', title: 'Foods', slot: 'sidebar', linkUrl: '/foods' })).toBe(422);
    expect(await bad({ type: 'banner', title: 'Hi', linkUrl: '/foods' })).toBe(422); // link needs a label
    expect(await bad({ ...faq, startsAt: '2030-01-01T00:00:00Z' })).toBe(422); // faqs are not scheduled
    expect(await bad({ type: 'banner', title: 'Hi', startsAt: '2030-02-01T00:00:00Z', endsAt: '2030-01-01T00:00:00Z' })).toBe(422);
    expect(await bad({ ...faq, status: 'published' })).toBe(422); // mass assignment
    expect(await bad({ ...faq, createdBy: '507f1f77bcf86cd799439011' })).toBe(422);
    expect(await ContentItem.countDocuments()).toBe(0);
  });

  it('allows one SEO entry per page', async () => {
    const a = await editor();
    const seo = { type: 'seo', title: 'NutriSync', body: 'Track food, water and workouts.', slot: 'home' };
    expect((await a.send('post', '/api/admin/content', seo)).status).toBe(201);
    const again = await a.send('post', '/api/admin/content', seo);
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('SEO_EXISTS');
  });

  it('updates, publishes, unpublishes, deletes and audits', async () => {
    const a = await editor();
    const { id } = (await a.send('post', '/api/admin/content', faq)).body.data.item;
    const upd = await a.send('patch', `/api/admin/content/${id}`, { title: 'Is NutriSync free?', body: 'Yes.' });
    expect(upd.status).toBe(200);
    expect(upd.body.data.item.title).toBe('Is NutriSync free?');
    expect((await a.send('post', `/api/admin/content/${id}/publish`)).body.data.item.status).toBe('published');
    // type cannot be changed
    expect((await a.send('patch', `/api/admin/content/${id}`, { type: 'banner', title: 'x', body: 'y' })).status).toBe(422);
    expect((await a.send('post', `/api/admin/content/${id}/unpublish`)).body.data.item.status).toBe('draft');
    expect((await a.send('delete', `/api/admin/content/${id}`)).status).toBe(200);
    expect((await a.agent.get(`/api/admin/content/${id}`)).status).toBe(404);
    const actions = (await AuditLog.find().lean()).map((l) => l.action).sort();
    expect(actions).toEqual(['content.create', 'content.delete', 'content.publish', 'content.unpublish', 'content.update']);
  });

  it('stops an editor without publish permission from removing live content', async () => {
    const boss = await editor();
    const { id } = (await boss.send('post', '/api/admin/content', faq)).body.data.item;
    await boss.send('post', `/api/admin/content/${id}/publish`);
    const writer = await editor(ROLES.NUTRITION_ADMIN, { grantedPermissions: ['content.update'] });
    expect((await writer.send('delete', `/api/admin/content/${id}`)).status).toBe(403);
  });

  it('filters and paginates the admin list', async () => {
    const a = await editor();
    await a.send('post', '/api/admin/content', faq);
    await a.send('post', '/api/admin/content', { type: 'announcement', title: 'News', body: 'Hello' });
    const res = await a.agent.get('/api/admin/content?type=faq&limit=5');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination.total).toBe(1);
    expect((await a.agent.get('/api/admin/content?type=nope')).status).toBe(422);
  });
});

describe('public content API', () => {
  it('shows only published items inside their schedule, grouped and ordered', async () => {
    const a = await editor();
    const make = async (body, publish = true) => {
      const { id } = (await a.send('post', '/api/admin/content', body)).body.data.item;
      if (publish) await a.send('post', `/api/admin/content/${id}/publish`);
      return id;
    };
    const past = new Date(Date.now() - 86400000).toISOString();
    const future = new Date(Date.now() + 86400000).toISOString();
    await make({ ...faq, sortOrder: 2 });
    await make({ type: 'faq', title: 'First?', body: 'Yes', sortOrder: 1 });
    await make({ type: 'faq', title: 'Draft?', body: 'No' }, false);
    await make({ type: 'banner', title: 'Live', startsAt: past, endsAt: future });
    await make({ type: 'banner', title: 'Not yet', startsAt: future });
    await make({ type: 'banner', title: 'Ended', endsAt: past });
    await make({ type: 'nav', title: 'Foods', slot: 'header', linkUrl: '/foods' });
    await make({ type: 'nav', title: 'Privacy', slot: 'footer', linkUrl: 'https://example.com/privacy' });
    await make({ type: 'seo', title: 'NutriSync', body: 'Track things.', slot: 'home' });

    const res = await request(app).get('/api/content'); // no sign-in needed
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.faqs.map((f) => f.question)).toEqual(['First?', 'Is it free?']);
    expect(d.banners.map((b) => b.title)).toEqual(['Live']);
    expect(d.navigation.header).toEqual([expect.objectContaining({ label: 'Foods', url: '/foods' })]);
    expect(d.navigation.footer).toHaveLength(1);
    expect(d.seo.home).toEqual({ title: 'NutriSync', description: 'Track things.' });
    expect(JSON.stringify(d)).not.toMatch(/createdBy|updatedBy|status/);
  });
});
