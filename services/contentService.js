import ContentItem from '../models/ContentItem.js';

// "Live" = published and inside its schedule window (if it has one).
export function liveFilter(now = new Date()) {
  return {
    status: 'published',
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gt: now } }] },
    ],
  };
}

const pic = (i) => i.image?.url ?? null;
const link = (i) => (i.linkUrl ? { url: i.linkUrl, label: i.linkLabel || i.linkUrl } : null);

// The shape the public apps receive. Only fields visitors need; no admin ids or timestamps.
export async function getPublicContent(now = new Date()) {
  const items = await ContentItem.find(liveFilter(now)).sort({ sortOrder: 1, createdAt: 1, _id: 1 }).lean();
  const of = (type) => items.filter((i) => i.type === type);
  return {
    banners: of('banner').map((i) => ({ id: String(i._id), title: i.title, body: i.body || '', link: link(i) })),
    announcements: of('announcement').map((i) => ({ id: String(i._id), title: i.title, body: i.body, link: link(i) })),
    hero: Object.fromEntries(of('hero').map((i) => [i.slot, { id: String(i._id), title: i.title, body: i.body || '', link: link(i), image: pic(i) }])),
    navigation: {
      header: of('nav').filter((i) => i.slot === 'header').map((i) => ({ id: String(i._id), label: i.title, url: i.linkUrl })),
      footer: of('nav').filter((i) => i.slot === 'footer').map((i) => ({ id: String(i._id), label: i.title, url: i.linkUrl })),
    },
    faqs: of('faq').map((i) => ({ id: String(i._id), question: i.title, answer: i.body })),
    sections: of('section').map((i) => ({ id: String(i._id), page: i.slot, title: i.title, body: i.body, link: link(i) })),
    seo: Object.fromEntries(of('seo').map((i) => [i.slot, { title: i.title, description: i.body }])),
  };
}
