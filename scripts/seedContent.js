// Adds the landing-page content (menu links, banner, announcements, sections, FAQs, SEO text).
// Safe to run again: an item is matched by type + title + placement and is never overwritten.
// Saved as published; use --draft to save drafts. Edit everything later from the admin Content page.
import dns from 'node:dns';

// Needed only when the MongoDB Atlas (mongodb+srv) lookup fails on this network (querySrv ECONNREFUSED). Set DNS_FALLBACK=off
// in .env to use the machine's own DNS instead. It does not affect HTTP errors such as 409, or a refused connection to :5000.
if (process.env.DNS_FALLBACK !== 'off') dns.setServers(['8.8.8.8', '8.8.4.4']);

import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import '../config/env.js';
import ContentItem from '../models/ContentItem.js';
import { siteContent } from './data/siteContent.js';

const asDraft = process.argv.includes('--draft');

async function main() {
  await connectDB();
  let added = 0;
  let skipped = 0;
  for (const item of siteContent) {
    const key = { type: item.type, title: item.title, slot: item.slot ?? undefined };
    // SEO text and heroes are one per placement, so they match on placement alone.
    const duplicate = item.type === 'seo' || item.type === 'hero' ? { type: item.type, slot: item.slot } : key;
    if (await ContentItem.exists(duplicate)) {
      skipped += 1;
      continue;
    }
    await ContentItem.create({ ...item, linkLabel: item.linkLabel, status: asDraft ? 'draft' : 'published' });
    added += 1;
  }
  console.log(`Content items added: ${added}, already present: ${skipped}.`);
}

try {
  await main();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
