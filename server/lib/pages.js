'use strict';

/*
 * The public pages, sent with their content already inside.
 *
 * The HTML files in /public stay the templates and still work on their own.
 * On the way out each one gets:
 *   - the JSON its scripts would otherwise fetch (read by Site.api in site.js),
 *     so showing the page needs no API calls and never meets the API rate limit
 *   - title, description, canonical, sharing tags and structured data
 *   - on the homepage, the real headline and a preload for the first poster
 */
const fs = require('fs');
const path = require('path');
const express = require('express');
const asyncHandler = require('./asyncHandler');
const { loaders } = require('./public-data');

const PAGES = {
  'index.html': ['settings', 'clients', 'categories', 'projects', 'services', 'experience', 'case-studies'],
  'projects.html': ['settings', 'categories', 'projects', 'case-studies'],
  'work.html': ['settings', 'categories', 'projects', 'clients'],
  'services.html': ['settings', 'services'],
  'service-detail.html': ['settings', 'services'],
  'start-project.html': ['settings'],
  'project.html': ['settings', 'case-studies', 'projects', 'categories'],
  'case-study.html': ['settings', 'case-studies', 'projects', 'categories']
};

const RESIZABLE = /^\/uploads\/(images\/[A-Za-z0-9_\-/]+\.(?:png|jpe?g|webp))$/i;

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** JSON that cannot close the script element it sits in. */
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Address of the site: SITE_URL when set, otherwise the one being visited. */
function siteUrl(req) {
  const fixed = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  return fixed || `${req.protocol}://${req.get('host')}`;
}

function images(projects) {
  return projects.flatMap((project) =>
    project.media.filter((item) => item.type !== 'video')
  );
}

/** Same markup as splitHeadline() in public/js/index.js. */
function headline(text) {
  const words = String(text).trim().split(/\s+/);
  const accent = words.length - Math.max(1, Math.floor(words.length * 0.4));
  return words
    .map((word, i) =>
      `${i === accent ? '<br>' : ''}<span class="w${i >= accent ? ' w--accent' : ''}" aria-hidden="true">` +
      `<span style="--i:${i}">${escapeHtml(word)}</span></span>`)
    .join(' ');
}

function fill(html, id, value) {
  if (!value) return html;
  return html.replace(new RegExp(`(<p id="${id}"|<p class="[^"]*" id="${id}")>[^<]*</p>`), (all, open) =>
    `${open}>${escapeHtml(value)}</p>`);
}

function homepage(html, settings, projects) {
  let out = fill(html, 'hero-role', settings.professional_title);
  out = fill(out, 'hero-description', settings.hero_description);
  if (settings.hero_headline) {
    out = out.replace(/<h1 id="hero-headline"[^>]*>[^<]*<\/h1>/, () =>
      `<h1 id="hero-headline" data-split class="is-split" aria-label="${escapeHtml(settings.hero_headline.trim())}">` +
      `${headline(settings.hero_headline)}</h1>`);
  }
  const all = images(projects);
  const pick = Number((html.match(/id="hero-work" data-picks="(\d+)/) || [])[1]);
  const first = all.find((item) => Number(item.id) === pick) || all[0];
  const file = first && RESIZABLE.exec(first.file_path);
  if (file) {
    // Must match the first image of renderHeroWork() in public/js/index.js
    const set = [480, 800, 1200].map((w) => `/img/${w}/${file[1]} ${w}w`).join(', ');
    out = out.replace('</head>', () =>
      `  <link rel="preload" as="image" imagesrcset="${escapeHtml(set)}" ` +
      'imagesizes="(max-width: 960px) 64vw, 37vw" fetchpriority="high">\n</head>');
  }
  return out;
}

function person(settings, base) {
  const profile = (host, value) => {
    const raw = String(value || '').trim();
    if (!raw) return null;
    return /^https?:\/\//i.test(raw) ? raw : `https://${host}/${raw.replace(/^@/, '')}`;
  };
  const out = {
    '@type': 'Person',
    '@id': `${base}/#person`,
    name: settings.name,
    url: `${base}/`,
    jobTitle: settings.professional_title,
    description: settings.meta_description || settings.hero_description,
    sameAs: [
      profile('instagram.com', settings.social_instagram),
      profile('behance.net', settings.social_behance),
      profile('linkedin.com/in', settings.social_linkedin),
      profile('facebook.com', settings.social_facebook)
    ].filter(Boolean)
  };
  if (settings.location) out.address = { '@type': 'PostalAddress', addressLocality: settings.location };
  if (settings.about_portrait) out.image = base + settings.about_portrait;
  return out;
}

/** What search engines and link previews need to know about this address. */
function describe(file, req, data, base) {
  const settings = data.settings.settings;
  const slug = String(req.query.slug || '');
  const author = { '@id': `${base}/#person` };
  if (file === 'index.html') {
    return {
      path: '/',
      title: settings.site_title,
      description: settings.meta_description,
      graph: [
        person(settings, base),
        { '@type': 'WebSite', '@id': `${base}/#website`, url: `${base}/`, name: settings.name, publisher: author }
      ]
    };
  }
  if (file === 'service-detail.html') {
    const service = data.services.services.find((item) => item.slug === slug);
    if (!service) return { path: '/services.html', missing: true };
    return {
      path: `/service-detail.html?slug=${encodeURIComponent(slug)}`,
      title: `${service.title} — Services — ${settings.name}`,
      description: service.description,
      graph: [
        person(settings, base),
        { '@type': 'Service', name: service.title, description: service.description || undefined, category: service.group, provider: author }
      ]
    };
  }
  if (file === 'project.html' || file === 'case-study.html') {
    const study = data['case-studies'].caseStudies.find((item) => item.slug === slug);
    if (!study) return { path: '/projects.html', missing: true };
    return {
      path: `/project.html?slug=${encodeURIComponent(slug)}`,
      title: `${study.title} — Case Study — ${settings.name}`,
      description: study.summary,
      graph: [
        person(settings, base),
        { '@type': 'CreativeWork', name: study.title, description: study.summary || undefined, creator: author }
      ]
    };
  }
  return { path: `/${file}` };
}

function head(html, about, data, base) {
  let out = html;
  const meta = (attr, name, value) => {
    out = out.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`), (all, a, b) =>
      a + escapeHtml(value) + b);
  };
  if (about.title) {
    out = out.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(about.title)}</title>`);
    meta('property', 'og:title', about.title);
  }
  if (about.description) {
    meta('name', 'description', about.description);
    meta('property', 'og:description', about.description);
  }
  const cover = data.projects && images(data.projects.projects)[0];
  const tags = [
    `<link rel="canonical" href="${escapeHtml(base + about.path)}">`,
    `<meta property="og:url" content="${escapeHtml(base + about.path)}">`,
    `<meta property="og:site_name" content="${escapeHtml(data.settings.settings.name)}">`,
    cover
      ? `<meta property="og:image" content="${escapeHtml(base + cover.file_path)}">\n  <meta name="twitter:card" content="summary_large_image">`
      : '<meta name="twitter:card" content="summary">'
  ];
  if (about.missing) tags.push('<meta name="robots" content="noindex">');
  if (about.graph) {
    tags.push(`<script type="application/ld+json">${safeJson({ '@context': 'https://schema.org', '@graph': about.graph })}</script>`);
  }
  return out.replace('</head>', () => `  ${tags.join('\n  ')}\n</head>`);
}

function createPages(publicDir) {
  const router = express.Router();

  async function render(file, req) {
    const names = PAGES[file];
    const [html, ...results] = await Promise.all([
      fs.promises.readFile(path.join(publicDir, file), 'utf8'),
      ...names.map((name) => loaders[name]())
    ]);
    const data = Object.fromEntries(names.map((name, i) => [name, results[i]]));
    const base = siteUrl(req);
    let out = head(html, describe(file, req, data, base), data, base);
    if (file === 'index.html') out = homepage(out, data.settings.settings, data.projects.projects);
    // Ahead of site.js, the first script on every page that reads it
    return out.replace('<script src="/js/site.js">', () =>
      `<script type="application/json" id="page-data">${safeJson(data)}</script>\n  <script src="/js/site.js">`);
  }

  Object.keys(PAGES).forEach((file) => {
    router.get(file === 'index.html' ? ['/', '/index.html'] : `/${file}`, asyncHandler(async (req, res) => {
      const html = await render(file, req);
      // Always checked with the server, so admin edits show at once; unchanged pages answer 304
      res.set('Cache-Control', 'no-cache').type('html').send(html);
    }));
  });

  router.get('/robots.txt', (req, res) => {
    res.type('text').send(`User-agent: *\nDisallow: /admin\n\nSitemap: ${siteUrl(req)}/sitemap.xml\n`);
  });

  router.get('/sitemap.xml', asyncHandler(async (req, res) => {
    const [{ services }, { caseStudies }] = await Promise.all([loaders.services(), loaders['case-studies']()]);
    const base = siteUrl(req);
    const entries = [
      ...['/', '/projects.html', '/work.html', '/services.html', '/start-project.html'].map((url) => [url]),
      ...services.map((item) => [`/service-detail.html?slug=${encodeURIComponent(item.slug)}`, item.updated_at]),
      ...caseStudies.map((item) => [`/project.html?slug=${encodeURIComponent(item.slug)}`, item.updated_at])
    ];
    res.type('application/xml').send(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.map(([url, changed]) =>
        `  <url><loc>${escapeHtml(base + url)}</loc>${changed ? `<lastmod>${escapeHtml(String(changed).slice(0, 10))}</lastmod>` : ''}</url>\n`).join('') +
      '</urlset>\n'
    );
  }));

  return router;
}

module.exports = { createPages };
