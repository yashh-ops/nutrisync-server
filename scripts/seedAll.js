// Runs every seed script in the right order.
//   npm run seed                       -> everything, published
//   npm run seed -- --draft            -> everything, saved as drafts (review in the admin panel, then publish)
//   npm run seed -- --only=foods,recipes
//   npm run seed:check                 -> validates the data files without touching a database
// Each step only ADDS what is missing, so it is safe to run again and never overwrites admin edits.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const STEPS = [
  ['foods', 'seedFoods.js'],
  ['recipes', 'seedRecipes.js'],
  ['workouts', 'seedWorkouts.js'],
  ['templates', 'seedMealPlanTemplates.js'],
  ['content', 'seedContent.js'],
];

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',').map((s) => s.trim()) : null;
const unknown = (only ?? []).filter((name) => !STEPS.some(([n]) => n === name));
if (unknown.length > 0) {
  console.error(`Unknown step: ${unknown.join(', ')}. Choose from: ${STEPS.map(([n]) => n).join(', ')}.`);
  process.exit(1);
}
const passThrough = args.filter((a) => a === '--draft');

for (const [name, file] of STEPS) {
  if (only && !only.includes(name)) continue;
  console.log(`\n== ${name} ==`);
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL(`./${file}`, import.meta.url)), ...passThrough], { stdio: 'inherit' });
  } catch {
    console.error(`\nStopped at "${name}". Fix the problem above and run again; completed steps will not repeat.`);
    process.exit(1);
  }
}
console.log('\nDone. All seeded data is example content: review it in the admin panel before real use.');
