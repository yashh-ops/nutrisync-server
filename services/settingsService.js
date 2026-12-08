import { SETTING_DEFS, defOf } from '../config/platformSettings.js';
import PlatformSetting from '../models/PlatformSetting.js';

// Settings are read on many requests, so they are cached briefly in memory. A change clears the cache on this server
// at once. With several servers, others pick it up within TTL_MS (document this for deployment).
const TTL_MS = 15000;
let cache = null;

export const clearSettingsCache = () => { cache = null; };

export async function getAllSettings() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.values;
  const rows = await PlatformSetting.find().lean();
  const stored = new Map(rows.map((r) => [r.key, r]));
  const values = Object.fromEntries(SETTING_DEFS.map((d) => [d.key, stored.has(d.key) ? stored.get(d.key).value : d.default]));
  cache = { at: Date.now(), values, stored };
  return values;
}

export async function getSetting(key) {
  if (!defOf(key)) throw new Error(`Unknown setting: ${key}`);
  return (await getAllSettings())[key];
}

// For the admin screen: every setting with its current value, default and when it was last changed.
export async function describeSettings() {
  const values = await getAllSettings();
  return SETTING_DEFS.map((d) => ({
    key: d.key, type: d.type, label: d.label, description: d.description, unit: d.unit, min: d.min, max: d.max,
    default: d.default, value: values[d.key], updatedAt: cache?.stored?.get(d.key)?.updatedAt ?? null,
  }));
}

// The values anyone may read (so the app can explain, for example, that sign-up is closed).
export async function getPublicSettings() {
  const { registrationOpen, publicContentBrowsing, imperialUnitsEnabled } = await getAllSettings();
  return { registrationOpen, publicContentBrowsing, imperialUnitsEnabled };
}
