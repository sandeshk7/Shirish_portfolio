'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const slugify = require('../../lib/slug');
const store = require('../../db/store');
const {
  imageUpload,
  cleanupTempFiles,
  processUploadedFile,
  deleteUploadByUrl
} = require('../../lib/upload');
const { toBoolean, toStringArray } = require('../../lib/parse');

const router = express.Router();
const services = store.services;

function parseService(body, { partial = false } = {}) {
  const data = {};

  if (!partial || 'title' in body) {
    const title = String(body.title || '').trim();
    if (!title) throw httpError(400, 'Service title is required.');
    data.title = title;
    data.slug = String(body.slug || '').trim() || slugify(title);
  } else if ('slug' in body) {
    data.slug = String(body.slug || '').trim() || slugify(body.slug || 'service');
  }

  if (!partial || 'group' in body) data.group = String(body.group || '').trim();
  if (!partial || 'description' in body) {
    data.description = String(body.description || '');
  }
  if (!partial || 'deliverables' in body) {
    data.deliverables = toStringArray(body.deliverables);
  }
  if (!partial || 'use_cases' in body) {
    data.use_cases = toStringArray(body.use_cases);
  }
  if (!partial || 'is_published' in body) {
    data.is_published = toBoolean(body.is_published, true);
  }

  return data;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await services.getAll();
    all.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        Number(a.id) - Number(b.id)
    );
    res.json({ services: all });
  })
);

router.post(
  '/reorder',
  asyncHandler(async (req, res) => {
    const order = Array.isArray(req.body.order) ? req.body.order : req.body.ids;
    if (!Array.isArray(order)) {
      throw httpError(400, 'order must be an array of service ids.');
    }
    await services.reorder(order.map(Number));
    res.json({ ok: true });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = parseService(req.body);
    data.slug = await slugify.uniqueSlug(services, data.slug);
    const all = await services.getAll();
    const service = await services.insert({
      ...data,
      thumbnail: '',
      sort_order: all.length
    });
    res.status(201).json({ service });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await services.getById(id))) throw httpError(404, 'Service not found.');
    const patch = parseService(req.body, { partial: true });
    if (patch.slug) {
      patch.slug = await slugify.uniqueSlug(services, patch.slug, id);
    }
    const service = await services.update(id, patch);
    res.json({ service });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await services.getById(id);
    if (!existing) throw httpError(404, 'Service not found.');

    if (existing.thumbnail) await deleteUploadByUrl(existing.thumbnail);
    const service = await services.remove(id);
    res.json({ service });
  })
);

router.post(
  '/:id/thumbnail',
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    try {
      const existing = await services.getById(id);
      if (!existing) throw httpError(404, 'Service not found.');
      if (!req.file) throw httpError(400, 'No file was uploaded.');

      const processed = await processUploadedFile(req.file, { thumb: false });
      if (existing.thumbnail) await deleteUploadByUrl(existing.thumbnail);

      const service = await services.update(id, { thumbnail: processed.file_path });
      res.json({ service });
    } finally {
      await cleanupTempFiles(req.file);
    }
  })
);

module.exports = router;
