'use strict';

function slugify(value) {
  return (
    String(value || '')
      .toLowerCase()
      .trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

async function uniqueSlug(collection, desired, excludeId = null) {
  const base = slugify(desired);
  const existing = await collection.getAll();
  const used = new Set(
    existing
      .filter((item) => excludeId == null || Number(item.id) !== Number(excludeId))
      .map((item) => String(item.slug || '').toLowerCase())
  );
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

slugify.uniqueSlug = uniqueSlug;

module.exports = slugify;
