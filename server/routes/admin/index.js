'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const store = require('../../db/store');

const categoriesRouter = require('./categories');
const clientsRouter = require('./clients');
const projectsRouter = require('./projects');
const mediaRouter = require('./media');
const servicesRouter = require('./services');
const contentRouter = require('./content');
const messagesRouter = require('./messages');

const router = express.Router();

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const [projects, media, categories, clients, messages] = await Promise.all([
      store.projects.getAll(),
      store.media.getAll(),
      store.categories.getAll(),
      store.clients.getAll(),
      store.contact_messages.getAll()
    ]);

    const recent = [...projects]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 5)
      .map((project) => ({
        id: project.id,
        title: project.title,
        status: project.status,
        year: project.year,
        created_at: project.created_at
      }));

    res.json({
      counts: {
        projects: projects.length,
        images: media.filter((item) => item.type !== 'video').length,
        media: media.length,
        categories: categories.length,
        clients: clients.length,
        published: projects.filter((project) => project.status === 'published').length,
        drafts: projects.filter((project) => project.status !== 'published').length,
        messages: messages.length,
        unread_messages: messages.filter(
          (item) => !item.is_read && item.status !== 'read'
        ).length
      },
      recent
    });
  })
);

router.use('/categories', categoriesRouter);
router.use('/clients', clientsRouter);
router.use('/projects', projectsRouter);
router.use('/media', mediaRouter);
router.use('/services', servicesRouter);
router.use('/messages', messagesRouter);
router.use('/', contentRouter);

module.exports = router;
