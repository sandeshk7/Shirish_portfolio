'use strict';

/* Published content, used by the public API and by the pages themselves. */
const store = require('../db/store');
const { buildTree } = require('./categories');
const { getSettings } = require('./settings');

const isPublished = (item) => item.is_published !== false && item.is_published !== 'false';

function sortByOrder(list) {
  return list.sort(
    (a, b) =>
      (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
      Number(a.id) - Number(b.id)
  );
}

async function projects() {
  const [published, media] = await Promise.all([
    store.projects.find((project) => project.status === 'published'),
    store.media.getAll()
  ]);
  return sortByOrder(published).map((project) => ({
    ...project,
    media: sortByOrder(media.filter((item) => Number(item.project_id) === Number(project.id)))
  }));
}

/** One loader per public endpoint; each returns that endpoint's exact response. */
const loaders = {
  settings: async () => ({ settings: await getSettings() }),
  categories: async () => ({
    categories: buildTree(await store.categories.getAll(), { publishedOnly: true })
  }),
  clients: async () => ({ clients: sortByOrder(await store.clients.getAll()) }),
  projects: async () => ({ projects: await projects() }),
  services: async () => ({ services: sortByOrder(await store.services.find(isPublished)) }),
  experience: async () => ({ experience: sortByOrder(await store.experience.getAll()) }),
  'case-studies': async () => ({
    caseStudies: sortByOrder(await store.case_studies.find(isPublished))
  })
};

module.exports = { loaders };
