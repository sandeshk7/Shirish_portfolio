'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const store = require('../../db/store');
const {
  upload,
  cleanupTempFiles,
  processUploadedFile,
  deleteUploadByUrl
} = require('../../lib/upload');

const router = express.Router();
const media = store.media;

async function enrich(items) {
  const projects = await store.projects.getAll();
  const byId = new Map(projects.map((project) => [Number(project.id), project]));
  return items.map((item) => {
    const project = byId.get(Number(item.project_id));
    return {
      ...item,
      project_title: project ? project.title : null
    };
  });
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await media.getAll();
    all.sort((a, b) => Number(b.id) - Number(a.id));
    res.json({ media: await enrich(all) });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await media.getById(id);
    if (!existing) throw httpError(404, 'Media item not found.');

    const patch = {};
    if ('alt_text' in req.body) patch.alt_text = String(req.body.alt_text || '');
    if ('caption' in req.body) patch.caption = String(req.body.caption || '');

    const updated = await media.update(id, patch);
    res.json({ media: updated });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await media.getById(id);
    if (!existing) throw httpError(404, 'Media item not found.');

    const projects = await store.projects.getAll();
    for (const project of projects) {
      if (Number(project.cover_media_id) === id) {
        await store.projects.update(project.id, { cover_media_id: null });
      }
    }

    const caseStudies = await store.case_studies.getAll();
    for (const study of caseStudies) {
      if (Number(study.cover_media_id) === id) {
        await store.case_studies.update(study.id, { cover_media_id: null });
      }
    }

    await deleteUploadByUrl(existing.file_path);
    if (existing.thumb_path && existing.thumb_path !== existing.file_path) {
      await deleteUploadByUrl(existing.thumb_path);
    }

    const removed = await media.remove(id);
    res.json({ media: removed });
  })
);

router.post(
  '/:id/replace',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    try {
      const existing = await media.getById(id);
      if (!existing) throw httpError(404, 'Media item not found.');
      if (!req.file) throw httpError(400, 'No file was uploaded.');

      const processed = await processUploadedFile(req.file);
      const updated = await media.update(id, {
        file_path: processed.file_path,
        thumb_path: processed.thumb_path,
        type: processed.type,
        width: processed.width,
        height: processed.height
      });

      await deleteUploadByUrl(existing.file_path);
      if (existing.thumb_path && existing.thumb_path !== existing.file_path) {
        await deleteUploadByUrl(existing.thumb_path);
      }

      res.json({ media: updated });
    } finally {
      await cleanupTempFiles(req.file);
    }
  })
);

module.exports = router;
