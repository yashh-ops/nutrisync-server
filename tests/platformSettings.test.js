import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { SETTING_DEFS, defOf, validateSettingValue } from '../config/platformSettings.js';
import { ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { clearSettingsCache } from '../services/settingsService.js';
import { clearDb, loginAdmin, makeAdmin, registerUser, startDb, stopDb } from './helpers.js';

describe('settings registry (pure)', () => {
  it('lists only settings that change behaviour, each with a type and default', () => {
    expect(SETTING_DEFS.map((d) => d.key).sort()).toEqual(['defaultHydrationTargetMl', 'imperialUnitsEnabled', 'publicContentBrowsing', 'registrationOpen']);
    for (const d of SETTING_DEFS) expect(['boolean', 'integer']).toContain(d.type);
    expect(defOf('nope')).toBeUndefined();
  });

  it('validates values by type and range', () => {
    expect(validateSettingValue('registrationOpen', false)).toBe(false);
    expect(() => validateSettingValue('registrationOpen', 'yes')).toThrow(/true or false/);
    expect(() => validateSettingValue('registrationOpen', 1)).toThrow(/true or false/);
    expect(validateSettingValue('defaultHydrationTargetMl', 2500)).toBe(2500);
    expect(() => validateSettingValue('defaultHydrationTargetMl', 100)).toThrow(/500 to 10000/);
    expect(() => validateSettingValue('defaultHydrationTargetMl', 2500.5)).toThrow(/whole number/);
    expect(() => validateSettingValue('defaultHydrationTargetMl', true)).toThrow(/whole number/);
    expect(() => validateSettingValue('jwtSecret', 'x')).toThrow(/Unknown/);
  });
});

const app = createApp();
beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => { await clearDb(); clearSettingsCache(); });

async function superAdmin() {
  const session = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
  return { ...session, put: (key, value) => session.agent.put(`/api/admin/settings/${key}`).set('X-CSRF-Token', session.csrf).send({ value }) };
}

describe('admin settings API', () => {
  it('is for admins with settings permissions only', async () => {
    expect((await request(app).get('/api/admin/settings')).status).toBe(401);
    const nutrition = await loginAdmin(app, await makeAdmin({ role: ROLES.NUTRITION_ADMIN }));
    expect((await nutrition.agent.get('/api/admin/settings')).status).toBe(403);

    const viewer = await loginAdmin(app, await makeAdmin({ role: ROLES.WORKOUT_ADMIN, grantedPermissions: ['settings.view'] }));
    expect((await viewer.agent.get('/api/admin/settings')).status).toBe(200);
    expect((await viewer.agent.put('/api/admin/settings/registrationOpen').set('X-CSRF-Token', viewer.csrf).send({ value: false })).status).toBe(403);
  });

  it('lists every setting with its default and current value, nothing secret', async () => {
    const a = await superAdmin();
    const { settings } = (await a.agent.get('/api/admin/settings')).body.data;
    expect(settings.map((s) => s.key).sort()).toEqual(['defaultHydrationTargetMl', 'imperialUnitsEnabled', 'publicContentBrowsing', 'registrationOpen']);
    expect(settings.find((s) => s.key === 'registrationOpen')).toMatchObject({ value: true, default: true, updatedAt: null });
    expect(JSON.stringify(settings)).not.toMatch(/secret|password|mongodb/i);
  });

  it('validates values, rejects unknown keys and unknown fields, and audits changes', async () => {
    const a = await superAdmin();
    expect((await a.put('registrationOpen', 'no')).status).toBe(422);
    expect((await a.put('defaultHydrationTargetMl', 50)).status).toBe(422);
    expect((await a.put('jwtSecret', 'x')).status).toBe(404);
    expect((await a.agent.put('/api/admin/settings/registrationOpen').set('X-CSRF-Token', a.csrf).send({ value: false, extra: 1 })).status).toBe(422);
    expect((await a.agent.put('/api/admin/settings/registrationOpen').send({ value: false })).status).toBe(403); // CSRF

    const saved = await a.put('defaultHydrationTargetMl', 2500);
    expect(saved.status).toBe(200);
    expect(saved.body.data.settings.find((s) => s.key === 'defaultHydrationTargetMl')).toMatchObject({ value: 2500, default: 2000 });
    const log = await AuditLog.findOne({ action: 'settings.update' }).lean();
    expect(log.metadata).toEqual({ key: 'defaultHydrationTargetMl', from: 2000, to: 2500 });
  });
});

describe('settings change real behaviour', () => {
  it('closes registration (existing users can still sign in) and tells the app', async () => {
    const existing = await registerUser(app, 'existing@example.com');
    const a = await superAdmin();
    await a.put('registrationOpen', false);

    expect((await request(app).get('/api/settings/public')).body.data.registrationOpen).toBe(false);
    const blocked = await request(app).post('/api/auth/register').send({ name: 'New Person', email: 'new@example.com', password: 'Passw0rdOK' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('REGISTRATION_CLOSED');
    expect((await request(app).post('/api/auth/login').send({ email: 'existing@example.com', password: 'Passw0rdOK' })).status).toBe(200);
    expect(existing.user.email).toBe('existing@example.com');

    await a.put('registrationOpen', true);
    expect((await request(app).post('/api/auth/register').send({ name: 'New Person', email: 'new@example.com', password: 'Passw0rdOK' })).status).toBe(201);
  });

  it('changes the default water target for people without their own, but not for people who chose one', async () => {
    const defaultUser = await registerUser(app, 'default@example.com');
    const ownUser = await registerUser(app, 'own@example.com');
    await ownUser.send('put', '/api/hydration/target', { ml: 3000 });
    const a = await superAdmin();
    await a.put('defaultHydrationTargetMl', 2600);

    const today = new Date().toISOString().slice(0, 10);
    expect((await defaultUser.agent.get(`/api/hydration?date=${today}`)).body.data.target).toMatchObject({ ml: 2600, isDefault: true });
    expect((await ownUser.agent.get(`/api/hydration?date=${today}`)).body.data.target).toMatchObject({ ml: 3000, isDefault: false });
  });

  it('can limit public browsing to signed-in users, and restore it', async () => {
    const category = await FoodCategory.create({ name: 'Grains', slug: 'grains' });
    await Food.create({ category: category._id, cuisine: 'indian', baseUnit: 'g', status: 'published', dataSource: { kind: 'sample' }, nutrition: { calories: 100, proteinG: 5, carbsG: 10, fatG: 4 }, name: 'Roti', slug: 'roti' });
    const member = await registerUser(app, 'member@example.com');
    const a = await superAdmin();

    expect((await request(app).get('/api/foods')).status).toBe(200);
    await a.put('publicContentBrowsing', false);
    for (const url of ['/api/foods', '/api/food-categories', '/api/recipes', '/api/exercises', '/api/workout-plans']) {
      expect((await request(app).get(url)).status, url).toBe(401);
      expect((await member.agent.get(url)).status, url).toBe(200);
    }
    expect((await request(app).get('/api/settings/public')).status).toBe(200); // the app can still read what it needs

    await a.put('publicContentBrowsing', true);
    expect((await request(app).get('/api/foods')).status).toBe(200);
  });

  it('stops people newly choosing imperial units when switched off, but lets current users keep theirs', async () => {
    const imperial = await registerUser(app, 'imperial@example.com');
    const metric = await registerUser(app, 'metric@example.com');
    expect((await imperial.patch({ preferences: { weightUnit: 'lb', volumeUnit: 'fl_oz' } })).status).toBe(200);
    const a = await superAdmin();
    await a.put('imperialUnitsEnabled', false);

    const blocked = await metric.patch({ preferences: { weightUnit: 'lb' } });
    expect(blocked.status).toBe(422);
    expect(blocked.body.code).toBe('UNIT_NOT_AVAILABLE');
    expect((await metric.patch({ preferences: { weightUnit: 'kg', heightUnit: 'cm' } })).status).toBe(200);
    // already on lb: saving lb again is fine; switching back to metric is fine; going back to imperial is not
    expect((await imperial.patch({ preferences: { weightUnit: 'lb' } })).status).toBe(200);
    expect((await imperial.patch({ preferences: { weightUnit: 'kg' } })).status).toBe(200);
    expect((await imperial.patch({ preferences: { weightUnit: 'lb' } })).status).toBe(422);

    await a.put('imperialUnitsEnabled', true);
    expect((await metric.patch({ preferences: { weightUnit: 'lb' } })).status).toBe(200);
  });

  it('shows only non-sensitive values publicly', async () => {
    const res = await request(app).get('/api/settings/public');
    expect(Object.keys(res.body.data).sort()).toEqual(['imperialUnitsEnabled', 'publicContentBrowsing', 'registrationOpen']);
  });
});
