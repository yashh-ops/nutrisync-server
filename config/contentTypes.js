// The kinds of managed content and the rules for each. Used by validators, controllers and the public endpoint.
export const CONTENT_TYPES = Object.freeze(['hero', 'banner', 'announcement', 'nav', 'faq', 'section', 'seo']);
export const NAV_SLOTS = Object.freeze(['header', 'footer']);
export const HERO_SLOTS = Object.freeze(['landing', 'dashboard']);
export const SEO_PAGES = Object.freeze(['home', 'foods', 'recipes', 'exercises', 'workout-plans']);
export const SECTION_SLOTS = Object.freeze(['home']);

// Which fields each type uses. `slot` means: nav = header|footer, seo = which page, section = which page.
export const TYPE_RULES = Object.freeze({
  hero: { title: { max: 80 }, body: { max: 300, required: false }, link: 'optional', slots: HERO_SLOTS, schedule: false, uniqueSlot: true, image: true },
  banner: { title: { max: 100 }, body: { max: 300, required: false }, link: 'optional', schedule: true },
  announcement: { title: { max: 100 }, body: { max: 600, required: true }, link: 'optional', schedule: true },
  nav: { title: { max: 30 }, body: null, link: 'required', slots: NAV_SLOTS, schedule: false },
  faq: { title: { max: 200 }, body: { max: 1500, required: true }, link: 'none', schedule: false },
  section: { title: { max: 100 }, body: { max: 1500, required: true }, link: 'optional', slots: SECTION_SLOTS, schedule: false },
  seo: { title: { max: 70 }, body: { max: 160, required: true }, link: 'none', slots: SEO_PAGES, schedule: false, uniqueSlot: true },
});
