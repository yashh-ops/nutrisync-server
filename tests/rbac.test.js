import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { PERMISSIONS, ROLES } from '../config/permissions.js';
import AuditLog from '../models/AuditLog.js';
import { getEffectivePermissions } from '../services/permissionService.js';
import { clearDb, loginAdmin, makeAdmin, startDb, stopDb } from './helpers.js';

const app = createApp();

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('effective permissions (unit)', () => {
  it('gives role defaults, then applies grants and revocations', () => {
    const base = { role: ROLES.NUTRITION_ADMIN, grantedPermissions: [], revokedPermissions: [] };
    const defaults = getEffectivePermissions(base);
    expect(defaults).toContain('nutrition.publish');
    expect(defaults).not.toContain('workouts.view');

    expect(getEffectivePermissions({ ...base, grantedPermissions: ['workouts.view'] })).toContain('workouts.view');
    expect(getEffectivePermissions({ ...base, revokedPermissions: ['nutrition.publish'] })).not.toContain('nutrition.publish');
  });

  it('lets a revoke win over a grant, and ignores overrides for Super Admin', () => {
    const both = { role: ROLES.WORKOUT_ADMIN, grantedPermissions: ['settings.update'], revokedPermissions: ['settings.update'] };
    expect(getEffectivePermissions(both)).not.toContain('settings.update');

    const superAdmin = { role: ROLES.SUPER_ADMIN, grantedPermissions: [], revokedPermissions: ['users.view'] };
    expect(getEffectivePermissions(superAdmin)).toEqual([...PERMISSIONS]);
  });
});

describe('admin authentication boundaries', () => {
  it('rejects unauthenticated requests', async () => {
    expect((await request(app).get('/api/admin/admins')).status).toBe(401);
  });

  it('does not accept a customer session on admin routes', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ name: 'Some User', email: 'u@example.com', password: 'Passw0rdOK' });
    expect((await agent.get('/api/admin/admins')).status).toBe(401);
  });

  it('denies a nutrition admin the admin-management area but allows a Super Admin', async () => {
    const nutrition = await loginAdmin(app, await makeAdmin());
    const denied = await nutrition.agent.get('/api/admin/admins');
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('PERMISSION_DENIED');

    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    expect((await superAdmin.agent.get('/api/admin/admins')).status).toBe(200);
  });
});

describe('permission changes apply immediately', () => {
  it('grants and then revokes access without a new login', async () => {
    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    const worker = await makeAdmin({ role: ROLES.WORKOUT_ADMIN });
    const session = await loginAdmin(app, worker);

    expect((await session.agent.get('/api/admin/audit-logs')).status).toBe(403);

    await superAdmin.agent.patch(`/api/admin/admins/${worker.id}/access`)
      .set('X-CSRF-Token', superAdmin.csrf).send({ grantedPermissions: ['audit_logs.view'] }).expect(200);
    expect((await session.agent.get('/api/admin/audit-logs')).status).toBe(200);

    await superAdmin.agent.patch(`/api/admin/admins/${worker.id}/access`)
      .set('X-CSRF-Token', superAdmin.csrf).send({ grantedPermissions: [], revokedPermissions: ['audit_logs.view'] }).expect(200);
    expect((await session.agent.get('/api/admin/audit-logs')).status).toBe(403);
  });
});

describe('privilege escalation protection', () => {
  async function setup() {
    // A workout admin who was deliberately trusted to view admins and assign roles.
    const actor = await makeAdmin({ role: ROLES.WORKOUT_ADMIN, grantedPermissions: ['admins.view', 'admins.assign_roles'] });
    const target = await makeAdmin({ role: ROLES.NUTRITION_ADMIN });
    const superAdmin = await makeAdmin({ role: ROLES.SUPER_ADMIN });
    return { actor, target, superAdmin, session: await loginAdmin(app, actor) };
  }
  const patchAccess = (session, id, body) =>
    session.agent.patch(`/api/admin/admins/${id}/access`).set('X-CSRF-Token', session.csrf).send(body);

  it('cannot change their own access', async () => {
    const { actor, session } = await setup();
    const res = await patchAccess(session, actor.id, { grantedPermissions: ['settings.update'] });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('cannot grant a permission they do not hold', async () => {
    const { target, session } = await setup();
    const res = await patchAccess(session, target.id, { grantedPermissions: ['settings.update'] });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PRIVILEGE_ESCALATION');
  });

  it('cannot create a Super Admin or edit one', async () => {
    const { target, superAdmin, session } = await setup();
    const promote = await patchAccess(session, target.id, { role: ROLES.SUPER_ADMIN });
    expect(promote.body.code).toBe('PRIVILEGE_ESCALATION');

    const touchSuper = await patchAccess(session, superAdmin.id, { revokedPermissions: ['users.view'] });
    expect(touchSuper.body.code).toBe('SUPER_ADMIN_PROTECTED');
  });

  it('can grant a permission they do hold', async () => {
    const { target, session } = await setup();
    const res = await patchAccess(session, target.id, { grantedPermissions: ['workouts.view'] });
    expect(res.status).toBe(200);
    expect(res.body.data.admin.effectivePermissions).toContain('workouts.view');
  });
});

describe('admin accounts', () => {
  it('rejects mass assignment and unknown fields', async () => {
    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    const target = await makeAdmin();
    const res = await superAdmin.agent.patch(`/api/admin/admins/${target.id}`)
      .set('X-CSRF-Token', superAdmin.csrf).send({ name: 'New Name', role: ROLES.SUPER_ADMIN });
    expect(res.status).toBe(422);
  });

  it('deactivation signs the admin out immediately and blocks login', async () => {
    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    const target = await makeAdmin();
    const targetSession = await loginAdmin(app, target);

    await superAdmin.agent.patch(`/api/admin/admins/${target.id}/status`)
      .set('X-CSRF-Token', superAdmin.csrf).send({ isActive: false }).expect(200);

    expect((await targetSession.agent.get('/api/admin/auth/me')).status).toBe(401);
    expect((await loginAdmin(app, target)).res.status).toBe(403);
  });

  it('does not let an admin deactivate themselves', async () => {
    const me = await makeAdmin({ role: ROLES.SUPER_ADMIN });
    const session = await loginAdmin(app, me);
    const res = await session.agent.patch(`/api/admin/admins/${me.id}/status`)
      .set('X-CSRF-Token', session.csrf).send({ isActive: false });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('requires a CSRF token on admin writes', async () => {
    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    const res = await superAdmin.agent.post('/api/admin/admins').send({});
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });
});

describe('audit logs', () => {
  it('records access changes and cannot be edited afterwards', async () => {
    const superAdmin = await loginAdmin(app, await makeAdmin({ role: ROLES.SUPER_ADMIN }));
    const target = await makeAdmin();
    await superAdmin.agent.patch(`/api/admin/admins/${target.id}/access`)
      .set('X-CSRF-Token', superAdmin.csrf).send({ grantedPermissions: ['settings.view'] }).expect(200);

    const list = await superAdmin.agent.get('/api/admin/audit-logs?action=admin.access_change');
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toMatch(/password/i);

    await expect(AuditLog.updateOne({}, { action: 'tampered' })).rejects.toThrow(/append-only/);
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/append-only/);
  });
});
