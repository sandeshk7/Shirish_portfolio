'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const slugify = require('../../lib/slug');
const store = require('../../db/store');
const {
  upload,
  cleanupTempFiles,
  processUploadedFile,
  deleteUploadByUrl
} = require('../../lib/upload');
const { toNumberOrNull, toBoolean } = require('../../lib/parse');

const router = express.Router();
const projects = store.projects;
const media = store.media;

function parseProject(body, { partial = false } = {}) {
  const data = {};

  if (!partial || 'title' in body) {
    const title = String(body.title || '').trim();
    if (!title) throw httpError(400, 'Project title is required.');
    data.title = title;
    data.slug = String(body.slug || '').trim() || slugify(title);
  } else if ('slug' in body) {
    data.slug = String(body.slug || '').trim() || slugify(body.slug || 'project');
  }

  if (!partial || 'description' in body) {
    data.description = String(body.description || '');
  }
  if (!partial || 'campaign_name' in body) {
    data.campaign_name = String(body.campaign_name || '');
  }
  if (!partial || 'year' in body) {
    data.year = toNumberOrNull(body.year);
  }
  if (!partial || 'category_id' in body) {
    data.category_id = toNumberOrNull(body.category_id);
  }
  if (!partial || 'client_id' in body) {
    data.client_id = toNumberOrNull(body.client_id);
  }
  if (!partial || 'status' in body) {
    const status = String(body.status || 'draft').toLowerCase();
    if (!['draft', 'published'].includes(status)) {
      throw httpError(400, 'status must be "draft" or "published".');
    }
    data.status = status;
  }
  if (!partial || 'is_featured' in body) {
    data.is_featured = toBoolean(body.is_featured, false);
  }
  if (!partial || 'cover_media_id' in body) {
    data.cover_media_id = toNumberOrNull(body.cover_media_id);
  }

  return data;
}

async function validateReferences(data) {
  if (
    data.category_id !== undefined &&
    data.category_id !== null &&
    !(await store.categories.getById(data.category_id))
  ) {
    throw httpError(400, 'Selected category was not found.');
  }
  if (
    data.client_id !== undefined &&
    data.client_id !== null &&
    !(await store.clients.getById(data.client_id))
  ) {
    throw httpError(400, 'Selected client was not found.');
  }
}

async function projectMedia(projectId) {
  const items = await media.find(
    (item) => Number(item.project_id) === Number(projectId)
  );
  items.sort(
    (a, b) =>
      (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
      Number(a.id) - Number(b.id)
  );
  return items;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await projects.getAll();
    all.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        Number(a.id) - Number(b.id)
    );
    res.json({ projects: all });
  })
);

router.post(
  '/reorder',
  asyncHandler(async (req, res) => {
    const order = Array.isArray(req.body.order) ? req.body.order : req.body.ids;
    if (!Array.isArray(order)) {
      throw httpError(400, 'order must be an array of project ids.');
    }
    await projects.reorder(order.map(Number));
    res.json({ ok: true });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const project = await projects.getById(id);
    if (!project) throw httpError(404, 'Project not found.');
    res.json({ project, media: await projectMedia(id) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = parseProject(req.body);
    data.slug = await slugify.uniqueSlug(projects, data.slug);
    await validateReferences(data);
    const all = await projects.getAll();
    const project = await projects.insert({
      ...data,
      sort_order: all.length
    });
    res.status(201).json({ project });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await projects.getById(id);
    if (!existing) throw httpError(404, 'Project not found.');

    const patch = parseProject(req.body, { partial: true });
    if (patch.slug) {
      patch.slug = await slugify.uniqueSlug(projects, patch.slug, id);
    }
    await validateReferences(patch);
    const project = await projects.update(id, patch);
    res.json({ project });
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await projects.getById(id))) throw httpError(404, 'Project not found.');
    const status = String(req.body.status || '').toLowerCase();
    if (!['draft', 'published'].includes(status)) {
      throw httpError(400, 'status must be "draft" or "published".');
    }
    const project = await projects.update(id, { status });
    res.json({ project });
  })
);

router.patch(
  '/:id/feature',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await projects.getById(id))) throw httpError(404, 'Project not found.');
    const project = await projects.update(id, {
      is_featured: toBoolean(req.body.is_featured, false)
    });
    res.json({ project });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await projects.getById(id);
    if (!existing) throw httpError(404, 'Project not found.');

    const items = await projectMedia(id);
    const deletedMediaIds = new Set(items.map((item) => Number(item.id)));
    for (const item of items) {
      await deleteUploadByUrl(item.file_path);
      if (item.thumb_path && item.thumb_path !== item.file_path) {
        await deleteUploadByUrl(item.thumb_path);
      }
      await media.remove(item.id);
    }

    if (deletedMediaIds.size > 0) {
      const caseStudies = await store.case_studies.getAll();
      for (const study of caseStudies) {
        if (deletedMediaIds.has(Number(study.cover_media_id))) {
          await store.case_studies.update(study.id, { cover_media_id: null });
        }
      }
    }

    const project = await projects.remove(id);
    res.json({ project });
  })
);

router.post(
  '/:id/media',
  upload.array('files', 50),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const files = req.files || [];
    try {
      if (!(await projects.getById(id))) throw httpError(404, 'Project not found.');
      if (files.length === 0) throw httpError(400, 'No files were uploaded.');

      const existing = await projectMedia(id);
      let sortOrder = existing.length;
      const created = [];

      for (const file of files) {
        const processed = await processUploadedFile(file);
        const record = await media.insert({
          project_id: id,
          file_path: processed.file_path,
          thumb_path: processed.thumb_path,
          type: processed.type,
          alt_text: '',
          caption: '',
          width: processed.width,
          height: processed.height,
          sort_order: sortOrder
        });
        sortOrder += 1;
        created.push(record);
      }

      const project = await projects.getById(id);
      if (project && !project.cover_media_id && created.length > 0) {
        await projects.update(id, { cover_media_id: created[0].id });
      }

      res.status(201).json({ media: created });
    } finally {
      await cleanupTempFiles(files);
    }
  })
);

router.put(
  '/:id/media/reorder',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const order = Array.isArray(req.body.order) ? req.body.order : req.body.ids;
    if (!Array.isArray(order)) {
      throw httpError(400, 'order must be an array of media ids.');
    }

    const items = await projectMedia(id);
    const allowed = new Set(items.map((item) => Number(item.id)));
    if (order.some((mediaId) => !allowed.has(Number(mediaId)))) {
      throw httpError(400, 'One or more media items do not belong to this project.');
    }

    await media.reorder(order.map(Number));
    res.json({ media: await projectMedia(id) });
  })
);

router.patch(
  '/:id/cover',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const project = await projects.getById(id);
    if (!project) throw httpError(404, 'Project not found.');

    const mediaId = toNumberOrNull(req.body.media_id ?? req.body.cover_media_id);
    if (mediaId !== null) {
      const item = await media.getById(mediaId);
      if (!item || Number(item.project_id) !== id) {
        throw httpError(400, 'Cover image must belong to this project.');
      }
    }

    const updated = await projects.update(id, { cover_media_id: mediaId });
    res.json({ project: updated });
  })
);

router.post(
  '/:id/media/:mediaId/replace',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const mediaId = Number(req.params.mediaId);
    try {
      const item = await media.getById(mediaId);
      if (!item || Number(item.project_id) !== id) {
        throw httpError(404, 'Media item not found for this project.');
      }
      if (!req.file) throw httpError(400, 'No file was uploaded.');

      const processed = await processUploadedFile(req.file);
      const updated = await media.update(mediaId, {
        file_path: processed.file_path,
        thumb_path: processed.thumb_path,
        type: processed.type,
        width: processed.width,
        height: processed.height
      });

      await deleteUploadByUrl(item.file_path);
      if (item.thumb_path && item.thumb_path !== item.file_path) {
        await deleteUploadByUrl(item.thumb_path);
      }

      res.json({ media: updated });
    } finally {
      await cleanupTempFiles(req.file);
    }
  })
);

module.exports = router;
