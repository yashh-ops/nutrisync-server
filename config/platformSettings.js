// The ONLY settings that exist. Each one changes real behaviour; there are no decorative switches.
// Adding a setting means adding it here AND using it in code. Secrets (database strings, JWT secrets) can never be
// settings: values live in the database and are shown in the admin panel, so they must never be sensitive.
export const SETTING_DEFS = Object.freeze([
  {
    key: 'registrationOpen', type: 'boolean', default: true,
    label: 'Allow new registrations',
    description: 'When off, nobody can create a new account (existing users are not affected). Sign-up pages explain this.',
  },
  {
    key: 'defaultHydrationTargetMl', type: 'integer', default: 2000, min: 500, max: 10000, unit: 'ml',
    label: 'Default daily water target',
    description: 'Used for people who have not chosen their own target. Changing it also changes how past days are shown for people on the default, because the default is not saved per person.',
  },
  {
    key: 'imperialUnitsEnabled', type: 'boolean', default: true,
    label: 'Offer imperial units (lb, ft/in, fl oz)',
    description: 'When off, people can only newly choose metric units (kg, cm, ml). Anyone already using an imperial unit keeps it until they switch to metric. Stored data is always metric, so nothing is converted or lost.',
  },
  {
    key: 'publicContentBrowsing', type: 'boolean', default: true,
    label: 'Public browsing of foods, recipes and workouts',
    description: 'When off, published foods, recipes, exercises and workout plans can only be browsed by signed-in users.',
  },
]);

export const SETTING_KEYS = SETTING_DEFS.map((d) => d.key);
export const defOf = (key) => SETTING_DEFS.find((d) => d.key === key);

// Returns the cleaned value, or throws a message. Booleans must be true/false; integers must be whole numbers in range.
export function validateSettingValue(key, value) {
  const def = defOf(key);
  if (!def) throw new Error('Unknown setting');
  if (def.type === 'boolean') {
    if (typeof value !== 'boolean') throw new Error('Use true or false');
    return value;
  }
  if (!Number.isInteger(value) || value < def.min || value > def.max) throw new Error(`Use a whole number from ${def.min} to ${def.max}`);
  return value;
}
