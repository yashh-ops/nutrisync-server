// Adds sample exercises and workout plans for development. Safe to run again: it only ADDS what is missing
// (matched by slug) and never changes existing items. Saved as published sample content (isSample = true);
// use --draft to save drafts instead.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import Exercise from '../models/Exercise.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import { slugify } from '../utils/slugify.js';
import { exercises } from './data/exercises.js';
import { extendedExercises } from './data/exercisesExtended.js';
import { moreExercises } from './data/exercisesMore.js';
import { plans } from './data/workoutPlans.js';
import { extendedPlans } from './data/workoutPlansExtended.js';
import { morePlans } from './data/workoutPlansMore.js';

const asDraft = process.argv.includes('--draft');
const stamp = () => ({ isSample: true, status: asDraft ? 'draft' : 'published', publishedAt: asDraft ? undefined : new Date() });

async function main() {
  await connectDB();

  let exercisesAdded = 0;
  for (const item of [...exercises, ...extendedExercises, ...moreExercises]) {
    const slug = slugify(item.name);
    if (await Exercise.exists({ slug })) continue;
    await Exercise.create({ ...item, slug, ...stamp() });
    exercisesAdded += 1;
  }

  const library = await Exercise.find({}).select('_id slug');
  const idBySlug = new Map(library.map((e) => [e.slug, e._id]));
  let plansAdded = 0;
  let plansSkipped = 0;
  for (const plan of [...plans, ...extendedPlans, ...morePlans]) {
    const slug = slugify(plan.name);
    if (await WorkoutPlan.exists({ slug })) {
      plansSkipped += 1;
      continue;
    }
    const days = plan.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map(({ exercise, ...rest }) => {
        if (!idBySlug.has(exercise)) throw new Error(`Exercise "${exercise}" is not in the library.`);
        return { ...rest, exercise: idBySlug.get(exercise) };
      }),
    }));
    await WorkoutPlan.create({ ...plan, slug, days, ...stamp() });
    plansAdded += 1;
  }

  console.log(`Exercises added: ${exercisesAdded}. Plans added: ${plansAdded}, already present: ${plansSkipped}.`);
  console.log('These are SAMPLE exercises and plans, not reviewed by a coach. Review them before real use.');
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
