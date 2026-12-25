'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');

const UPLOAD_ROOT = path.resolve(path.join(__dirname, '..', 'uploads'));
const TEMP_DIR = path.join(UPLOAD_ROOT, '.tmp');
fs.mkdirSync(TEMP_DIR, { recursive: true });

const MAX_UPLOAD_BYTES = (Number(process.env.MAX_UPLOAD_MB) || 100) * 1024 * 1024;
const IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);
const VIDEO_MIME = new Set(['video/mp4']);
const ALLOWED_MIME = new Set([...IMAGE_MIME, ...VIDEO_MIME]);

function makeFilter(allowedSet, errorMessage) {
  return function filter(req, file, cb) {
    if (!allowedSet.has(file.mimetype)) {
      const err = new Error(errorMessage(file.mimetype));
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  };
}

const tempStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TEMP_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10) || '';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  }
});

const upload = multer({
  storage: tempStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 50 },
  fileFilter: makeFilter(
    ALLOWED_MIME,
    (mime) => `Unsupported file type: ${mime || 'unknown'}. Allowed: JPG, PNG, WebP, GIF, MP4.`
  )
});

const imageUpload = multer({
  storage: tempStorage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: makeFilter(
    IMAGE_MIME,
    (mime) => `Unsupported image type: ${mime || 'unknown'}. Allowed: JPG, PNG, WebP, GIF.`
  )
});

const cvUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(UPLOAD_ROOT, 'cv');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, `shirish-cv-${Date.now()}.pdf`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      const err = new Error('Only PDF files are allowed for the CV.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

async function readMagicBytes(filePath, length = 12) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function assertPdfFile(filePath) {
  const head = await readMagicBytes(filePath, 5);
  if (head.toString('ascii') !== '%PDF-') {
    await fs.promises.unlink(filePath).catch(() => {});
    const err = new Error('The uploaded file is not a valid PDF document.');
    err.status = 400;
    throw err;
  }
}

async function assertMp4File(filePath) {
  const head = await readMagicBytes(filePath, 12);
  if (head.length < 8 || head.subarray(4, 8).toString('ascii') !== 'ftyp') {
    const err = new Error('The uploaded file is not a valid MP4 video.');
    err.status = 400;
    throw err;
  }
}

function urlFor(absolutePath) {
  return `/uploads/${path
    .relative(UPLOAD_ROOT, absolutePath)
    .split(path.sep)
    .join('/')}`;
}

function monthFolder() {
  const now = new Date();
  return path.join(
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, '0')
  );
}

async function processImage(file, { thumb = true } = {}) {
  const isGif = file.mimetype === 'image/gif';
  const image = sharp(file.path, { animated: isGif });
  const meta = await image.metadata();

  if (!meta.width || !meta.height) {
    const err = new Error('The uploaded image could not be read.');
    err.status = 400;
    throw err;
  }

  const dir = path.join(UPLOAD_ROOT, 'images', monthFolder());
  await fs.promises.mkdir(dir, { recursive: true });

  const base = crypto.randomUUID();
  let ext = '.webp';
  if (file.mimetype === 'image/jpeg') ext = '.jpg';
  else if (file.mimetype === 'image/png') ext = '.png';
  else if (file.mimetype === 'image/gif') ext = '.gif';

  const outputPath = path.join(dir, `${base}${ext}`);
  const thumbPath = path.join(dir, `${base}-thumb.webp`);

  let pipeline = sharp(file.path, { animated: isGif });
  if (meta.width > 2400) {
    pipeline = pipeline.resize({ width: 2400, withoutEnlargement: true });
  }
  if (file.mimetype === 'image/jpeg') pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
  else if (file.mimetype === 'image/png') pipeline = pipeline.png({ compressionLevel: 9 });
  else if (file.mimetype === 'image/webp') pipeline = pipeline.webp({ quality: 82 });
  else if (isGif) pipeline = pipeline.gif();
  await pipeline.toFile(outputPath);

  if (thumb) {
    await sharp(file.path)
      .resize({ width: 480, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toFile(thumbPath);
  }

  return {
    type: 'image',
    file_path: urlFor(outputPath),
    thumb_path: thumb ? urlFor(thumbPath) : '',
    width: meta.width,
    height: meta.height
  };
}

async function processVideo(file) {
  await assertMp4File(file.path);
  const dir = path.join(UPLOAD_ROOT, 'videos', monthFolder());
  await fs.promises.mkdir(dir, { recursive: true });
  const destination = path.join(dir, `${crypto.randomUUID()}.mp4`);

  try {
    await fs.promises.rename(file.path, destination);
  } catch (err) {
    await fs.promises.copyFile(file.path, destination);
  }

  return {
    type: 'video',
    file_path: urlFor(destination),
    thumb_path: '',
    width: 0,
    height: 0
  };
}

async function processUploadedFile(file, options = {}) {
  try {
    if (IMAGE_MIME.has(file.mimetype)) return await processImage(file, options);
    if (VIDEO_MIME.has(file.mimetype)) return await processVideo(file);
    const err = new Error('Unsupported file type.');
    err.status = 400;
    throw err;
  } finally {
    fs.promises.unlink(file.path).catch(() => {});
  }
}

async function cleanupTempFiles(files) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  await Promise.all(
    list.map((file) => (file && file.path ? fs.promises.unlink(file.path).catch(() => {}) : Promise.resolve()))
  );
}

function absoluteFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const relative = url.replace(/^\/+/, '').replace(/^uploads\//, '');
  const root = path.resolve(UPLOAD_ROOT);
  const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  const absolute = path.resolve(root, relative);
  if (!absolute.startsWith(rootPrefix)) return null;
  return absolute;
}

async function deleteUploadByUrl(url) {
  const absolute = absoluteFromUrl(url);
  if (!absolute) return;
  await fs.promises.unlink(absolute).catch(() => {});
}

module.exports = {
  UPLOAD_ROOT,
  upload,
  imageUpload,
  cvUpload,
  assertPdfFile,
  cleanupTempFiles,
  processUploadedFile,
  deleteUploadByUrl
};
