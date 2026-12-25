'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const slugify = require('../../lib/slug');
const store = require('../../db/store');
const { toNumberOrNull } = require('../../lib/parse');

const router = express.Router();
const clients = store.clients;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await clients.getAll();
    all.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        Number(a.id) - Number(b.id)
    );
    res.json({ clients: all });
  })
);

router.post(
  '/reorder',
  asyncHandler(async (req, res) => {
    const order = Array.isArray(req.body.order) ? req.body.order : req.body.ids;
    if (!Array.isArray(order)) {
      throw httpError(400, 'order must be an array of client ids.');
    }
    await clients.reorder(order.map(Number));
    res.json({ ok: true });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = String(req.body.name || '').trim();
    if (!name) throw httpError(400, 'Client name is required.');

    const categoryId = toNumberOrNull(req.body.category_id);
    if (categoryId !== null && !(await store.categories.getById(categoryId))) {
      throw httpError(400, 'Assigned category not found.');
    }

    const all = await clients.getAll();
    const client = await clients.insert({
      name,
      slug: await slugify.uniqueSlug(clients, String(req.body.slug || '').trim() || name),
      category_id: categoryId,
      sort_order: all.length
    });

    res.status(201).json({ client });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await clients.getById(id);
    if (!existing) throw httpError(404, 'Client not found.');

    const patch = {};
    if ('name' in req.body) {
      const name = String(req.body.name || '').trim();
      if (!name) throw httpError(400, 'Client name is required.');
      patch.name = name;
    }
    if ('slug' in req.body) {
      patch.slug = await slugify.uniqueSlug(
        clients,
        String(req.body.slug || '').trim() || patch.name || existing.name,
        id
      );
    }
    if ('category_id' in req.body) {
      const categoryId = toNumberOrNull(req.body.category_id);
      if (categoryId !== null && !(await store.categories.getById(categoryId))) {
        throw httpError(400, 'Assigned category not found.');
      }
      patch.category_id = categoryId;
    }

    const client = await clients.update(id, patch);
    res.json({ client });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await clients.getById(id);
    if (!existing) throw httpError(404, 'Client not found.');

    const projects = await store.projects.find(
      (project) => Number(project.client_id) === id
    );
    if (projects.length > 0) {
      throw httpError(
        409,
        `Cannot delete "${existing.name}": ${projects.length} project(s) still use this client. Move or delete those projects first.`
      );
    }

    const client = await clients.remove(id);
    res.json({ client });
  })
);

module.exports = router;
