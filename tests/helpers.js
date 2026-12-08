import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import Admin from '../models/Admin.js';
import AuditLog from '../models/AuditLog.js';
import ContentItem from '../models/ContentItem.js';
import MealPlanTemplate from '../models/MealPlanTemplate.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import HydrationLog from '../models/HydrationLog.js';
import MealPlan from '../models/MealPlan.js';
import MealLog from '../models/MealLog.js';
import Exercise from '../models/Exercise.js';
import Goal from '../models/Goal.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import UserWorkout from '../models/UserWorkout.js';
import WorkoutSession from '../models/WorkoutSession.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import Recipe from '../models/Recipe.js';
import NutritionTarget from '../models/NutritionTarget.js';
import User from '../models/User.js';

let mongod;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Admin.init(), AuditLog.init(), NutritionTarget.init(), Food.init(), FoodCategory.init(), MealLog.init(), HydrationLog.init(), Recipe.init(), MealPlan.init(), Exercise.init(), WorkoutPlan.init(), UserWorkout.init(), WorkoutSession.init(), Goal.init(), ProgressMeasurement.init(), ContentItem.init(), MealPlanTemplate.init()]); // build unique indexes
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongod?.stop();
}

export async function clearDb() {
  // Native collection calls bypass the audit log's append-only Mongoose hooks (test cleanup only).
  for (const collection of Object.values(mongoose.connection.collections)) {
    await collection.deleteMany({});
  }
}

export const ADMIN_PASSWORD = 'AdminPassw0rd!';
let counter = 0;

export function makeAdmin(overrides = {}) {
  counter += 1;
  return Admin.create({
    name: 'Test Admin',
    email: `admin${counter}@example.com`,
    password: ADMIN_PASSWORD,
    role: 'nutrition_admin',
    ...overrides,
  });
}

export async function loginAdmin(app, admin) {
  const agent = request.agent(app);
  const res = await agent.post('/api/admin/auth/login').send({ email: admin.email, password: ADMIN_PASSWORD });
  return { agent, csrf: res.body.data?.csrfToken, res };
}

// Registers a customer and returns helpers that already send the session cookie and CSRF token.
export async function registerUser(app, email = 'sarah@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Sarah Johnson', email, password: 'Passw0rdOK' });
  const csrf = res.body.data.csrfToken;
  const send = (method, url, body) => agent[method](url).set('X-CSRF-Token', csrf).send(body);
  return { agent, csrf, user: res.body.data.user, send };
}
