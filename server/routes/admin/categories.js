'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const slugify = require('../../lib/slug');
const store = require('../../db/store');
const { buildTree, descendantIds } = require('../../lib/categories');
const { toNumberOrNull, toBoolean } = require('../../lib/parse');

const router = express.Router();
const categories = store.categories;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await categories.getAll();
    res.json({ categories: all, tree: buildTree(all) });
  })
);

router.post(
  '/reorder',
  asyncHandler(async (req, res) => {
    const order = Array.isArray(req.body.order) ? req.body.order : req.body.ids;
    if (!Array.isArray(order)) {
      throw httpError(400, 'order must be an array of category ids.');
    }
    await categories.reorder(order.map(Number));
    res.json({ ok: true });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = String(req.body.name || '').trim();
    if (!name) throw httpError(400, 'Category name is required.');

    const parentId = toNumberOrNull(req.body.parent_id);
    if (parentId !== null && !(await categories.getById(parentId))) {
      throw httpError(400, 'Parent category not found.');
    }

    const all = await categories.getAll();
    const siblings = all.filter(
      (category) => toNumberOrNull(category.parent_id) === parentId
    );

    const category = await categories.insert({
      name,
      slug: await slugify.uniqueSlug(categories, String(req.body.slug || '').trim() || name),
      parent_id: parentId,
      is_published: toBoolean(req.body.is_published, true),
      sort_order: siblings.length
    });

    res.status(201).json({ category });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await categories.getById(id);
    if (!existing) throw httpError(404, 'Category not found.');

    const patch = {};
    if ('name' in req.body) {
      const name = String(req.body.name || '').trim();
      if (!name) throw httpError(400, 'Category name is required.');
      patch.name = name;
    }
    if ('slug' in req.body) {
      patch.slug = await slugify.uniqueSlug(
        categories,
        String(req.body.slug || '').trim() || patch.name || existing.name,
        id
      );
    }
    if ('is_published' in req.body) {
      patch.is_published = toBoolean(req.body.is_published, existing.is_published);
    }
    if ('parent_id' in req.body) {
      const parentId = toNumberOrNull(req.body.parent_id);
      const all = await categories.getAll();
      if (parentId !== null) {
        const forbidden = [id, ...descendantIds(all, id)];
        if (forbidden.includes(parentId)) {
          throw httpError(
            400,
            'A category cannot be moved under itself or one of its descendants.'
          );
        }
        if (!all.some((category) => Number(category.id) === parentId)) {
          throw httpError(400, 'Parent category not found.');
        }
      }
      patch.parent_id = parentId;
    }

    const category = await categories.update(id, patch);
    res.json({ category });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await categories.getById(id);
    if (!existing) throw httpError(404, 'Category not found.');

    const projects = await store.projects.find(
      (project) => Number(project.category_id) === id
    );
    if (projects.length > 0) {
      throw httpError(
        409,
        `Cannot delete "${existing.name}": ${projects.length} project(s) still use this category. Move or delete those projects first.`
      );
    }

    const all = await categories.getAll();
    const children = all.filter(
      (category) => Number(category.parent_id) === id
    );
    if (children.length > 0) {
      throw httpError(
        409,
        `Cannot delete "${existing.name}": it has ${children.length} subcategor${children.length === 1 ? 'y' : 'ies'}. Delete or move them first.`
      );
    }

    const category = await categories.remove(id);
    res.json({ category });
  })
);

module.exports = router;
