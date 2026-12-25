'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const slugify = require('../../lib/slug');
const store = require('../../db/store');
const { getSettings, setSettings } = require('../../lib/settings');
const {
  imageUpload,
  cvUpload,
  assertPdfFile,
  cleanupTempFiles,
  processUploadedFile,
  deleteUploadByUrl
} = require('../../lib/upload');
const { toNumberOrNull, toBoolean } = require('../../lib/parse');

const router = express.Router();
const caseStudies = store.case_studies;
const experience = store.experience;

async function sortedExperience() {
  const all = await experience.getAll();
  all.sort(
    (a, b) =>
      (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
      Number(a.id) - Number(b.id)
  );
  return all;
}

router.get(
  '/case-studies',
  asyncHandler(async (req, res) => {
    const all = await caseStudies.getAll();
    all.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        Number(a.id) - Number(b.id)
    );
    res.json({ caseStudies: all });
  })
);

router.post(
  '/case-studies',
  asyncHandler(async (req, res) => {
    const title = String(req.body.title || '').trim();
    if (!title) throw httpError(400, 'Case study title is required.');
    const all = await caseStudies.getAll();
    const record = await caseStudies.insert({
      title,
      slug: await slugify.uniqueSlug(caseStudies, String(req.body.slug || '').trim() || title),
      summary: String(req.body.summary || ''),
      content: String(req.body.content || ''),
      cover_media_id: toNumberOrNull(req.body.cover_media_id),
      is_published: toBoolean(req.body.is_published, true),
      sort_order: all.length
    });
    res.status(201).json({ caseStudy: record });
  })
);

router.put(
  '/case-studies/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await caseStudies.getById(id);
    if (!existing) throw httpError(404, 'Case study not found.');

    const patch = {};
    if ('title' in req.body) {
      const title = String(req.body.title || '').trim();
      if (!title) throw httpError(400, 'Case study title is required.');
      patch.title = title;
    }
    if ('slug' in req.body) {
      patch.slug = await slugify.uniqueSlug(
        caseStudies,
        String(req.body.slug || '').trim() || patch.title || existing.title,
        id
      );
    }
    if ('summary' in req.body) patch.summary = String(req.body.summary || '');
    if ('content' in req.body) patch.content = String(req.body.content || '');
    if ('cover_media_id' in req.body) {
      patch.cover_media_id = toNumberOrNull(req.body.cover_media_id);
    }
    if ('is_published' in req.body) {
      patch.is_published = toBoolean(req.body.is_published, existing.is_published);
    }

    const caseStudy = await caseStudies.update(id, patch);
    res.json({ caseStudy });
  })
);

router.delete(
  '/case-studies/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await caseStudies.getById(id))) {
      throw httpError(404, 'Case study not found.');
    }
    res.json({ caseStudy: await caseStudies.remove(id) });
  })
);

router.get(
  '/content',
  asyncHandler(async (req, res) => {
    res.json({
      settings: await getSettings(),
      experience: await sortedExperience()
    });
  })
);

router.put(
  '/content',
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    if (body.settings && typeof body.settings === 'object') {
      await setSettings(body.settings);
    }

    if (Array.isArray(body.experience)) {
      const current = await experience.getAll();
      const kept = new Set();
      let order = 0;

      for (const entry of body.experience) {
        const data = {
          role: String(entry.role || '').trim(),
          company: String(entry.company || '').trim(),
          description: String(entry.description || ''),
          start_date: entry.start_date || null,
          end_date: entry.end_date || null,
          sort_order: order
        };
        order += 1;

        const existing = entry.id
          ? current.find((item) => Number(item.id) === Number(entry.id))
          : null;

        if (existing) {
          await experience.update(existing.id, data);
          kept.add(Number(existing.id));
        } else {
          const inserted = await experience.insert(data);
          kept.add(Number(inserted.id));
        }
      }

      for (const item of current) {
        if (!kept.has(Number(item.id))) await experience.remove(item.id);
      }
    }

    res.json({
      settings: await getSettings(),
      experience: await sortedExperience()
    });
  })
);

router.post(
  '/content/cv',
  cvUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw httpError(400, 'No CV file was uploaded.');
    await assertPdfFile(req.file.path);

    const settings = await getSettings();
    const previous = settings.cv_url;
    const url = `/uploads/cv/${req.file.filename}`;

    await setSettings({
      cv_url: url,
      cv_name: req.file.originalname || req.file.filename
    });

    if (previous && previous !== url) {
      await deleteUploadByUrl(previous);
    }

    res.json({ cv_url: url, cv_name: req.file.originalname || req.file.filename });
  })
);

router.post(
  '/content/portrait',
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw httpError(400, 'No portrait image was uploaded.');
    try {
      const processed = await processUploadedFile(req.file, { thumb: false });
      const settings = await getSettings();
      const previous = settings.about_portrait;

      await setSettings({ about_portrait: processed.file_path });
      if (previous && previous !== processed.file_path) {
        await deleteUploadByUrl(previous);
      }
      res.json({ about_portrait: processed.file_path });
    } finally {
      await cleanupTempFiles(req.file);
    }
  })
);

router.delete(
  '/content/portrait',
  asyncHandler(async (req, res) => {
    const settings = await getSettings();
    const previous = settings.about_portrait;
    await setSettings({ about_portrait: '' });
    if (previous) {
      await deleteUploadByUrl(previous);
    }
    res.json({ about_portrait: '' });
  })
);

router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    res.json({ settings: await getSettings() });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const patch = req.body && req.body.settings ? req.body.settings : req.body;
    if (!patch || typeof patch !== 'object') {
      throw httpError(400, 'A settings object is required.');
    }
    res.json({ settings: await setSettings(patch) });
  })
);

module.exports = router;
