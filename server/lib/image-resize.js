/*
 * On-demand responsive images.
 *
 *   GET /img/<width>/images/2026/12/<file>.png
 *
 * Returns a WebP copy of an uploaded image at one of a few fixed widths,
 * generated once with sharp and cached on disk, so pages never have to ship
 * multi-megabyte originals. Originals are left untouched; anything that
 * cannot be resized falls back to the original file.
 */
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const WIDTHS = new Set([480, 800, 1200, 1600, 2000]);
const SAFE_PATH = /^images\/[A-Za-z0-9_\-/]+\.(png|jpe?g|webp)$/i;
const CACHE_AGE = 30 * 24 * 60 * 60; // seconds

function createImageResizer({ uploadsDir, cacheDir }) {
  const root = path.resolve(uploadsDir);
  const cacheRoot = path.resolve(cacheDir);
  const pending = new Map();

  async function build(source, target, width) {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await sharp(source)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78, effort: 4 })
      .toFile(tmp);
    await fs.promises.rename(tmp, target);
  }

  return async function imageResizer(req, res, next) {
    const width = Number(req.params.width);
    const rel = req.params[0] || '';
    if (!WIDTHS.has(width) || !SAFE_PATH.test(rel) || rel.includes('..')) {
      return res.status(404).end();
    }

    const source = path.resolve(root, rel);
    if (!source.startsWith(root + path.sep)) return res.status(404).end();

    const target = path.resolve(cacheRoot, String(width), rel.replace(/\.[^.]+$/, '.webp'));
    if (!target.startsWith(cacheRoot + path.sep)) return res.status(404).end();

    const send = () => res.sendFile(target, {
      headers: { 'Cache-Control': `public, max-age=${CACHE_AGE}, immutable` }
    });

    try {
      await fs.promises.access(target);
      return send();
    } catch (missing) {
      // Not cached yet — build it below.
    }

    try {
      await fs.promises.access(source);
    } catch (err) {
      return res.status(404).end();
    }

    try {
      if (!pending.has(target)) {
        pending.set(target, build(source, target, width).finally(() => pending.delete(target)));
      }
      await pending.get(target);
      return send();
    } catch (err) {
      // If sharp cannot handle the file, serve the original instead.
      return res.redirect(302, `/uploads/${rel}`);
    }
  };
}

module.exports = { createImageResizer };
