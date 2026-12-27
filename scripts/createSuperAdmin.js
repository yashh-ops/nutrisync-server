// One-time, controlled way to create the first Super Admin. There is no public endpoint for this.
// Usage (PowerShell/bash): set SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD (and optionally SUPER_ADMIN_NAME) then:
//   npm run admin:create-super
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import { ROLES } from '../config/permissions.js';
import Admin from '../models/Admin.js';
import AuditLog from '../models/AuditLog.js';

const name = (process.env.SUPER_ADMIN_NAME || 'Super Admin').trim();
const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.SUPER_ADMIN_PASSWORD || '';

function fail(message) {
  console.error(`Error: ${message}`);
  process.exitCode = 1;
}

async function main() {
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Set SUPER_ADMIN_EMAIL to a valid email address.');
  if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return fail('SUPER_ADMIN_PASSWORD must be at least 12 characters and include a letter and a number.');
  }

  await connectDB();

  if (await Admin.exists({ role: ROLES.SUPER_ADMIN })) {
    return fail('A Super Admin already exists. Create more admins from the admin panel instead.');
  }

  const admin = await Admin.create({ name, email, password, role: ROLES.SUPER_ADMIN });
  await AuditLog.create({
    admin: admin._id,
    adminEmail: email,
    action: 'admin.bootstrap',
    resourceType: 'Admin',
    resourceId: String(admin._id),
    metadata: { via: 'scripts/createSuperAdmin.js' },
  });
  console.log(`Super Admin created: ${email}`);
  console.log('Remove SUPER_ADMIN_PASSWORD from your environment/.env now.');
}

try {
  await main();
} catch (err) {
  fail(err.message);
} finally {
  await mongoose.disconnect();
}
