'use strict';

const store = require('../db/store');

const ALLOWED_KEYS = new Set([
  'name',
  'professional_title',
  'location',
  'brand',
  'hero_headline',
  'hero_description',
  'about_headline',
  'about_text',
  'about_portrait',
  'core_skills',
  'toolkit',
  'contact_headline',
  'contact_intro',
  'contact_email',
  'starting_price',
  'social_instagram',
  'social_behance',
  'social_linkedin',
  'social_facebook',
  'social_whatsapp',
  'available_for_freelance',
  'availability_text',
  'site_title',
  'meta_description',
  'footer_note',
  'cv_url',
  'cv_name'
]);

async function getSettings() {
  const rows = await store.settings.getAll();
  const settings = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return settings;
}

async function setSettings(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return getSettings();
  }
  const rows = await store.settings.getAll();

  for (const [key, value] of Object.entries(patch)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    const existing = rows.find((row) => row.key === key);
    if (existing) {
      await store.settings.update(existing.id, { value });
    } else {
      const inserted = await store.settings.insert({ key, value });
      rows.push(inserted);
    }
  }

  return getSettings();
}

module.exports = { getSettings, setSettings };
