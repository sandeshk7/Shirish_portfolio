require('dotenv').config();

const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const FileStore = require('session-file-store')(session);
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const compression = require('compression');

const apiRoutes = require('./routes');
const { createImageResizer } = require('./lib/image-resize');
const { createPages } = require('./lib/pages');

const ROOT = path.join(__dirname, '..');
const ADMIN_DIR = path.join(ROOT, 'admin');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, 'data');
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions');

const SESSION_SECRET = String(process.env.SESSION_SECRET || '').trim();
if (
  !SESSION_SECRET ||
  SESSION_SECRET === 'replace-with-a-long-random-string' ||
  SESSION_SECRET.length < 32
) {
  console.error(
    'SESSION_SECRET is missing, insecure, or uses the placeholder value. Copy .env.example to .env and set a random 32+ character SESSION_SECRET.'
  );
  process.exit(1);
}

fs.mkdirSync(SESSIONS_DIR, { recursive: true });

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const TRUST_PROXY =
  process.env.TRUST_PROXY === 'true' ||
  process.env.TRUST_PROXY === '1' ||
  process.env.NODE_ENV === 'production';

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY ? 1 : false);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
// gzip every text response (HTML, CSS, JS, JSON) — the three.js bundle alone
// shrinks from ~690 KB to ~170 KB.
app.use(compression());
app.use(
  cors({
    origin: ALLOWED_ORIGINS.length ? ALLOWED_ORIGINS : false,
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Only API calls count toward the limit — static assets and uploaded images
// would otherwise exhaust it after a few gallery page views.
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX) || 300,
    standardHeaders: true,
    legacyHeaders: false
  })
);

app.use(
  session({
    store: new FileStore({
      path: SESSIONS_DIR,
      ttl: 60 * 60 * 24,
      retries: 0,
      reapInterval: 3600,
      logFn: () => {}
    }),
    name: 'portfolio.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24
    }
  })
);

function verifySameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const referer = req.get('referer');
  const host = req.get('host');
  let sourceOrigin = null;
  if (origin) {
    sourceOrigin = origin;
  } else if (referer) {
    try {
      sourceOrigin = new URL(referer).origin;
    } catch (err) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  }
  if (!sourceOrigin) return next();
  if (ALLOWED_ORIGINS.includes(sourceOrigin)) return next();
  try {
    const parsed = new URL(sourceOrigin);
    if (host && parsed.host === host) return next();
  } catch (err) {
    // Fall through to 403
  }
  return res.status(403).json({ error: 'Cross-site request blocked.' });
}

app.use(['/api/auth', '/api/admin'], verifySameOrigin);

app.get('/favicon.ico', (req, res) => {
  res.status(204).end();
});

// Responsive copies of uploaded images, e.g. /img/1200/images/2026/12/x.png
app.get('/img/:width/*', createImageResizer({
  uploadsDir: path.join(__dirname, 'uploads'),
  cacheDir: path.join(__dirname, '.image-cache')
}));

app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));

app.use('/api', apiRoutes);

app.use('/admin/assets', express.static(path.join(ADMIN_DIR, 'assets')));

app.get(['/admin', '/admin/'], (req, res) => {
  if (req.session && req.session.admin) {
    return res.redirect('/admin/dashboard.html');
  }
  return res.redirect('/admin/login.html');
});

app.use(
  '/admin',
  (req, res, next) => {
    if (req.path === '/login.html' || req.path.startsWith('/assets/')) {
      return next();
    }
    if (!req.session || !req.session.admin) {
      const target = encodeURIComponent(req.originalUrl || '/admin/dashboard.html');
      return res.redirect(`/admin/login.html?next=${target}`);
    }
    next();
  },
  express.static(ADMIN_DIR)
);

// Third-party bundles are versioned in package.json and never change in place.
app.use('/vendor', express.static(path.join(PUBLIC_DIR, 'vendor'), { maxAge: '30d', immutable: true }));
app.use('/', createPages(PUBLIC_DIR));
app.use('/', express.static(PUBLIC_DIR));

app.use((req, res) => {
  if (req.path.startsWith('/api/') || req.accepts('json', 'html') === 'json') {
    return res.status(404).json({ error: 'Not found' });
  }
  res
    .status(404)
    .type('html')
    .send(
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 — Not Found</title><link rel="stylesheet" href="/css/styles.css"></head><body><main class="container" style="padding:96px var(--gutter)"><span class="eyebrow">404</span><h1>Page not found.</h1><p style="margin:20px 0;color:var(--muted)">The page you requested does not exist.</p><a class="button" href="/index.html">Return home</a></main></body></html>'
    );
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err.name === 'MulterError') {
    status = 400;
    message = `Upload failed: ${err.message}`;
  }

  if (status >= 500) console.error(err);
  res.status(status).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

module.exports = app;
