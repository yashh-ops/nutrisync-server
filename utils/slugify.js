// "Paneer (Cottage Cheese)" -> "paneer-cottage-cheese"
export const slugify = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['\u2019]/g, '') // "Child's pose" -> "childs-pose", not "child-s-pose"
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

// Makes user text safe to put inside a regular expression (so "." or "(" are just characters).
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
