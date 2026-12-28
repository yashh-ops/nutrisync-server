// Finds and downloads a stock photo for every seed item, so you do not have to find and rename them by hand.
//   npm run seed:images:download -- --dry-run        show the search for each item, download nothing
//   npm run seed:images:download                     download up to 90 missing pictures (see --limit)
//   npm run seed:images:download -- --only=foods --limit=150
//   npm run images:foods                             foods only, saved straight into frontend/public/images/foods/ (the local
//                                                    food pictures the website shows by default; see docs/FOOD_IMAGES.md)
// Photos come from Pexels (free API key: pexels.com/api, put PEXELS_API_KEY=... in backend/.env). They are saved as
// seed-images/<folder>/<slug>.jpg, the exact names "npm run seed:images" expects. Then run that command to upload them.
//
// Honest limits: it searches by NAME, so some photos will be wrong or generic (regional dishes and specific exercises
// especially). Open seed-images/REVIEW.html, note the wrong ones, delete those files and run this again: it picks the
// next best result for each missing file and never reuses a photo. Pexels asks you to credit it and the photographers:
// seed-images/CREDITS.csv lists them. Read Pexels' current licence and API terms before launch.
// Files already in a folder (yours, or from an earlier run) are never replaced.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { slugify } from '../utils/slugify.js';
import { imageQueries } from './data/imageQueries.js';
import { IMAGE_GROUPS } from './listSeedImages.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const dryRun = flag('--dry-run');
const only = value('--only')?.split(',').map((s) => s.trim());
const limit = Number(value('--limit') ?? 90); // items per run: the free key allows about 200 searches an hour

const root = fileURLToPath(new URL('../seed-images/', import.meta.url)); // state, credits and the review page always live here
const dest = value('--dest'); // --dest=frontend puts the pictures into frontend/public/images/ instead of seed-images/
const out = dest === 'frontend' ? fileURLToPath(new URL('../../frontend/public/images/', import.meta.url)) : root;
const statePath = `${root}_download-state.json`;
const queriesPath = value('--queries') ?? `${root}queries.json`; // optional { "foods/idiyappam": "string hoppers" }
const KEY = process.env.PEXELS_API_KEY;

const GENERIC = { foods: 'indian food', recipes: 'healthy meal', exercises: 'fitness workout', 'workout-plans': 'fitness workout', 'meal-plan-templates': 'healthy meal prep', content: 'healthy food' };
const HEROES = { 'hero-landing': 'healthy food ingredients table', 'hero-dashboard': 'healthy meal preparation kitchen' };
const SKIP_WORDS = new Set(['with', 'and', 'the', 'home', 'week', 'plan', 'food', 'dish', 'workout', 'exercise']);
const SUFFIX = { foods: 'food', recipes: 'food', exercises: 'exercise', 'workout-plans': 'workout', 'meal-plan-templates': 'healthy meal prep' };

const tidy = (name) => name.replace(/\([^)]*\)/g, '').replace(/,.*$/, '').replace(/\b(cooked|raw|boiled|dry|fresh|roasted|steamed|grilled)\b/gi, '').replace(/\s+/g, ' ').trim();
const queryFor = (group, name, custom) => custom[`${group.folder}/${slugify(name)}`] ?? imageQueries[`${group.folder}/${slugify(name)}`] ?? (group.literal ? HEROES[name] : `${tidy(name)} ${SUFFIX[group.folder]}`);
const keywords = (name) => tidy(name).toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !SKIP_WORDS.has(w));

async function main() {
  if (!KEY && !dryRun) throw new Error('Add PEXELS_API_KEY=your-key to backend/.env first (free at pexels.com/api).');
  mkdirSync(root, { recursive: true });
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
  const custom = existsSync(queriesPath) ? JSON.parse(readFileSync(queriesPath, 'utf8')) : {};
  const usedIds = new Set(Object.values(state).flatMap((s) => s.tried ?? []));
  let handled = 0;
  let stopped = '';
  const counts = { saved: 0, skipped: 0, none: 0 };

  async function search(query) {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&orientation=landscape`;
    const response = await fetch(url, { headers: { Authorization: KEY } });
    if (response.status === 429) { stopped = 'Pexels rate limit reached. Run the command again in about an hour; finished pictures are kept.'; return null; }
    if (response.status === 401) throw new Error('Pexels rejected the key. Check PEXELS_API_KEY in backend/.env.');
    if (!response.ok) throw new Error(`Pexels search failed (${response.status}).`);
    if (Number(response.headers.get('x-ratelimit-remaining')) === 1) stopped = 'Pexels rate limit almost used up. Run again in about an hour.';
    await new Promise((r) => setTimeout(r, 700)); // be gentle
    return (await response.json()).photos ?? [];
  }

  outer: for (const group of IMAGE_GROUPS) {
    if (only && !only.includes(group.folder)) continue;
    mkdirSync(`${out}${group.folder}`, { recursive: true });
    for (const name of group.names) {
      const slug = group.literal ? name : slugify(name);
      const key = `${group.folder}/${slug}`;
      const file = `${out}${key}.jpg`;
      if (['.jpg', '.jpeg', '.png', '.webp', '.avif'].some((ext) => existsSync(`${out}${key}${ext}`))) { counts.skipped += 1; continue; }
      if (handled >= limit) { stopped = stopped || `Stopped after ${limit} items (--limit). Run again to continue.`; break outer; }
      handled += 1;
      const query = queryFor(group, name, custom);
      if (dryRun) { console.log(`${key.padEnd(55)} search: "${query}"`); continue; }

      const tried = state[key]?.tried ?? [];
      const wanted = keywords(name);
      let photos = await search(query);
      if (photos === null) break outer;
      let pool = photos.filter((p) => !usedIds.has(p.id) && !tried.includes(p.id));
      if (pool.length === 0) {
        photos = await search(GENERIC[group.folder]);
        if (photos === null) break outer;
        pool = photos.filter((p) => !usedIds.has(p.id) && !tried.includes(p.id));
      }
      if (pool.length === 0) { counts.none += 1; console.log(`  no new photo found: ${key}`); continue; }
      // Prefer a photo whose description mentions the item; otherwise take the first and mark it for review.
      const best = pool.find((p) => wanted.some((w) => (p.alt ?? '').toLowerCase().includes(w)));
      const photo = best ?? pool[0];
      const download = await fetch(group.literal ? photo.src.large2x : photo.src.large);
      const buffer = Buffer.from(await download.arrayBuffer());
      if (!download.ok || buffer[0] !== 0xff || buffer[1] !== 0xd8) { console.log(`  download failed: ${key}`); continue; }
      writeFileSync(file, buffer);
      usedIds.add(photo.id);
      state[key] = {
        tried: [...tried, photo.id],
        chosen: { id: photo.id, query, confidence: best ? 'match' : 'check', alt: photo.alt ?? '', page: photo.url, photographer: photo.photographer, photographerUrl: photo.photographer_url, item: name, folder: group.folder, slug },
      };
      writeFileSync(statePath, JSON.stringify(state, null, 1));
      counts.saved += 1;
      console.log(`  saved ${key}${best ? '' : '   (check)'}`);
      if (stopped) break outer;
    }
  }

  if (!dryRun) writeReports(state);
  console.log(`\n${dryRun ? 'Would search for' : 'Saved'}: ${dryRun ? handled : counts.saved}. Already had a file: ${counts.skipped}. No new photo found: ${counts.none}.`);
  if (stopped) console.log(stopped);
  if (!dryRun && counts.saved) console.log(`Next: open backend/seed-images/REVIEW.html, delete files that look wrong, run this again to replace them${dest === 'frontend' ? '. Then commit frontend/public/images/foods and push.' : ', then run: npm run seed:images'}`);
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const csv = (t) => `"${String(t ?? '').replace(/"/g, '""')}"`;

// CREDITS.csv for attribution and REVIEW.html to check pictures at a glance (uncertain ones first).
const imgBase = dest === 'frontend' ? '../../frontend/public/images/' : ''; // where REVIEW.html finds the pictures
function writeReports(state) {
  const rows = Object.entries(state).filter(([key, s]) => s.chosen && existsSync(`${out}${key}.jpg`)).map(([key, s]) => ({ key, ...s.chosen }));
  writeFileSync(`${root}CREDITS.csv`, `${['folder,slug,item,confidence,search,photographer,photographer_page,photo_page'].concat(rows.map((r) => [r.folder, r.slug, csv(r.item), r.confidence, csv(r.query), csv(r.photographer), r.photographerUrl, r.page].join(','))).join('\n')}\n`);
  rows.sort((a, b) => (a.confidence === b.confidence ? a.key.localeCompare(b.key) : a.confidence === 'check' ? -1 : 1));
  const cards = rows.map((r) => `<figure class="${r.confidence}"><img src="${esc(imgBase)}${esc(r.key)}.jpg" loading="lazy" alt=""><figcaption><b>${esc(r.item)}</b><br>${esc(r.key)}.jpg<br><small>search: ${esc(r.query)}${r.confidence === 'check' ? ' &middot; check' : ''}</small></figcaption></figure>`).join('\n');
  writeFileSync(`${root}REVIEW.html`, `<!doctype html><meta charset="utf-8"><title>Seed picture review</title><style>body{font:14px system-ui;margin:20px;background:#f5f4ea}figure{display:inline-block;width:220px;margin:8px;vertical-align:top;background:#fff;border:1px solid #ddd;border-radius:8px;overflow:hidden}figure.check{border-color:#d9a441;border-width:2px}img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}figcaption{padding:8px}</style><h1>Review pictures (${rows.length})</h1><p>Amber = picked without a matching description, check these first. Delete a wrong file, then run the download command again to get another one.</p>\n${cards}`);
}

try {
  await main();
} catch (error) {
  console.error('Download failed:', error.message);
  process.exitCode = 1;
}
