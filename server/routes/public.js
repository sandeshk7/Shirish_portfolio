'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const store = require('../db/store');
const asyncHandler = require('../lib/asyncHandler');
const httpError = require('../lib/errors');
const { buildTree } = require('../lib/categories');
const { getSettings } = require('../lib/settings');

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent. Please try again later.' }
});

function sortByOrder(list) {
  return list.sort(
    (a, b) =>
      (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
      Number(a.id) - Number(b.id)
  );
}

async function projectMedia(projectId) {
  const items = await store.media.find(
    (item) => Number(item.project_id) === Number(projectId)
  );
  sortByOrder(items);
  return items;
}

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categories = await store.categories.getAll();
    res.json({ categories: buildTree(categories, { publishedOnly: true }) });
  })
);

router.get(
  '/clients',
  asyncHandler(async (req, res) => {
    const clients = await store.clients.getAll();
    res.json({ clients: sortByOrder(clients) });
  })
);

router.get(
  '/projects',
  asyncHandler(async (req, res) => {
    const projects = await store.projects.find(
      (project) => project.status === 'published'
    );
    sortByOrder(projects);
    const withMedia = [];
    for (const project of projects) {
      withMedia.push({ ...project, media: await projectMedia(project.id) });
    }
    res.json({ projects: withMedia });
  })
);

router.get(
  '/experience',
  asyncHandler(async (req, res) => {
    const experience = await store.experience.getAll();
    res.json({ experience: sortByOrder(experience) });
  })
);

router.get(
  '/services',
  asyncHandler(async (req, res) => {
    const services = await store.services.find(
      (service) => service.is_published !== false && service.is_published !== 'false'
    );
    res.json({ services: sortByOrder(services) });
  })
);

router.get(
  '/case-studies',
  asyncHandler(async (req, res) => {
    const caseStudies = await store.case_studies.find(
      (item) => item.is_published !== false && item.is_published !== 'false'
    );
    res.json({ caseStudies: sortByOrder(caseStudies) });
  })
);

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    res.json({ settings: await getSettings() });
  })
);

router.post(
  '/contact',
  contactLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const projectType = String(body.project_type || '').trim();
    const budget = String(body.budget || '').trim();
    const message = String(body.message || '').trim();

    if (!name || name.length > 120) {
      throw httpError(400, 'Please enter your name (up to 120 characters).');
    }
    if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError(400, 'Please enter a valid email address.');
    }
    if (!projectType || projectType.length > 100) {
      throw httpError(400, 'Please select a project type.');
    }
    if (budget.length > 100) {
      throw httpError(400, 'Budget must be 100 characters or fewer.');
    }
    if (!message || message.length > 5000) {
      throw httpError(400, 'Please enter a message (up to 5000 characters).');
    }

    await store.contact_messages.insert({
      name,
      email,
      project_type: projectType,
      budget,
      message,
      is_read: false,
      status: 'new'
    });

    res.status(201).json({
      ok: true,
      email_configured: false,
      message:
        'Thanks for reaching out. Your message has been saved. Email delivery is not configured, so no email was sent.'
    });
  })
);

module.exports = router;
