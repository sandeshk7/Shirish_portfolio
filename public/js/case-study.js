(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;
  var gallery = [];
  var lightboxIndex = 0;
  var lastFocus = null;

  function renderBlock(text) {
    var lines = String(text || '').split(/\r?\n/);
    var html = [];
    var listItems = [];
    var swatches = [];

    function flushList() {
      if (!listItems.length) return;
      html.push('<ul>' + listItems.map(function (item) {
        return '<li>' + esc(item) + '</li>';
      }).join('') + '</ul>');
      listItems = [];
    }

    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) {
        flushList();
        return;
      }
      if (/^[-•]\s+/.test(line)) {
        var clean = line.replace(/^[-•]\s+/, '');
        listItems.push(clean);
        var hexMatches = clean.match(/#[0-9A-Fa-f]{6}\b/g);
        if (hexMatches) {
          hexMatches.forEach(function (hex) {
            swatches.push({ hex: hex.toUpperCase(), label: clean });
          });
        }
      } else {
        flushList();
        html.push('<p>' + esc(line) + '</p>');
      }
    });
    flushList();

    if (swatches.length) {
      html.push('<div class="swatch-grid">' + swatches.map(function (s) {
        return '<div class="swatch"><span class="swatch-chip" style="background:' + esc(s.hex) +
          '" aria-hidden="true"></span><span>' + esc(s.hex) + '</span></div>';
      }).join('') + '</div>');
    }

    return html.join('');
  }

  function parseSections(content) {
    var raw = String(content || '').trim();
    if (!raw) return [];
    var parts = raw.split(/^##\s+/m);
    var sections = [];
    parts.forEach(function (part) {
      var trimmed = part.trim();
      if (!trimmed) return;
      var nl = trimmed.indexOf('\n');
      if (nl === -1) {
        sections.push({ heading: 'Overview', body: trimmed });
      } else {
        var heading = trimmed.slice(0, nl).trim();
        var body = trimmed.slice(nl + 1).trim();
        if (body) sections.push({ heading: heading, body: body });
      }
    });
    return sections;
  }

  function flattenTree(nodes, out) {
    out = out || [];
    (nodes || []).forEach(function (node) {
      out.push(node);
      if (node.children) flattenTree(node.children, out);
    });
    return out;
  }

  function collectIds(node, set) {
    set = set || new Set();
    set.add(Number(node.id));
    (node.children || []).forEach(function (child) { collectIds(child, set); });
    return set;
  }

  function findMedia(projects, mediaId) {
    if (mediaId == null) return null;
    for (var i = 0; i < projects.length; i += 1) {
      var media = projects[i].media || [];
      var found = media.find(function (item) { return Number(item.id) === Number(mediaId); });
      if (found) return { media: found, project: projects[i] };
    }
    return null;
  }

  function collectCaseStudyProjects(item, projects, categoriesTree) {
    var matched = [];
    var seenIds = new Set();
    var slug = String(item.slug || '').toLowerCase();

    var cover = findMedia(projects, item.cover_media_id);
    if (cover && cover.project) {
      seenIds.add(Number(cover.project.id));
      matched.push(cover.project);
    }

    var allCats = flattenTree(categoriesTree);
    var targetCatIds = new Set();

    if (slug.indexOf('fonepoints') !== -1) {
      var fpRoot = allCats.find(function (c) { return c.slug === 'design-for-fonepoints'; });
      if (fpRoot) collectIds(fpRoot, targetCatIds);
    } else if (slug.indexOf('manchester') !== -1) {
      var ppRoot = allCats.find(function (c) { return c.slug === 'personal-projects'; });
      if (ppRoot) collectIds(ppRoot, targetCatIds);
    }

    projects.forEach(function (project) {
      if (seenIds.has(Number(project.id))) return;
      var titleSlug = String(project.title || '').toLowerCase();
      var campSlug = String(project.campaign_name || '').toLowerCase();
      var inCat = targetCatIds.has(Number(project.category_id));
      if (slug.indexOf('fonepoints') !== -1 && inCat) {
        seenIds.add(Number(project.id));
        matched.push(project);
      } else if (slug.indexOf('manchester') !== -1 &&
        (titleSlug.indexOf('manchester') !== -1 || campSlug.indexOf('manchester') !== -1)) {
        seenIds.add(Number(project.id));
        matched.push(project);
      }
    });

    return matched;
  }

  function metaCellsFor(item) {
    var slug = String(item.slug || '').toLowerCase();
    if (slug.indexOf('fonepoints') !== -1) {
      return [
        ['Client / Brand', 'Fonepoints (F1Soft Group)'],
        ['Role', 'Graphics Designer'],
        ['Scope', 'Social, In-App & GDN Creatives'],
        ['Context', 'Team & Brand Guideline Execution']
      ];
    }
    if (slug.indexOf('manchester') !== -1) {
      return [
        ['Project Type', 'Independent Personal Concept'],
        ['Direction', 'Editorial / Modern Sports'],
        ['Scope', 'Social Media Visual Identity System'],
        ['Affiliation', 'Unofficial / Self-Initiated']
      ];
    }
    return [
      ['Case Study', item.title],
      ['Designer', 'Shirish Adhikari'],
      ['Category', 'Selected Work'],
      ['Status', 'Published']
    ];
  }

  function workLinkFor(item) {
    var slug = String(item.slug || '').toLowerCase();
    if (slug.indexOf('fonepoints') !== -1) {
      return { href: '/work.html#/design-for-fonepoints', label: 'Browse Design for Fonepoints →' };
    }
    if (slug.indexOf('manchester') !== -1) {
      return { href: '/work.html#/personal-projects?campaign=manchester-united', label: 'Browse Personal Projects →' };
    }
    return { href: '/work.html', label: 'Explore Selected Work →' };
  }

  function render(caseStudies, projects, categoriesTree, item) {
    var cover = findMedia(projects, item.cover_media_id);
    var matchingProjects = collectCaseStudyProjects(item, projects, categoriesTree);

    gallery = [];
    var seenMedia = new Set();
    matchingProjects.forEach(function (project) {
      (project.media || []).forEach(function (media) {
        if (seenMedia.has(Number(media.id))) return;
        seenMedia.add(Number(media.id));
        gallery.push({ media: media, project: project });
      });
    });

    var heroMedia = cover ? cover.media : (gallery.length ? gallery[0].media : null);

    var coverHtml = '';
    if (heroMedia && heroMedia.type !== 'video') {
      coverHtml = '<div class="case-cover"><img ' + Site.imgAttrs(heroMedia.file_path, '100vw', [800, 1200, 1600, 2000]) + ' alt="' +
        esc(heroMedia.alt_text || item.title) + '"></div>';
    } else if (heroMedia && heroMedia.type === 'video') {
      coverHtml = '<div class="case-cover"><video src="' + esc(heroMedia.file_path) +
        '" controls playsinline preload="metadata"></video></div>';
    } else {
      var initials = String(item.title || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 4);
      coverHtml = '<div class="case-cover"><div class="case-cover-placeholder">' +
        '<span>' + esc(initials) + '</span>' +
        '<small>Hero artwork appears automatically once media is attached in the CMS</small>' +
      '</div></div>';
    }

    var sections = parseSections(item.content);
    var sectionsHtml = sections.length
      ? '<div class="case-sections">' + sections.map(function (sec, idx) {
          return '<section class="case-section-row">' +
            '<div class="case-section-label">' +
              '<span class="case-section-index">' + String(idx + 1).padStart(2, '0') + '</span>' +
              '<h2>' + esc(sec.heading) + '</h2>' +
            '</div>' +
            '<div class="case-body">' + renderBlock(sec.body) + '</div>' +
          '</section>';
        }).join('') + '</div>'
      : '<div class="case-sections"><section class="case-section-row">' +
          '<div class="case-section-label"><span class="case-section-index">01</span><h2>Overview</h2></div>' +
          '<div class="case-body"><p class="muted">The full write-up for this case study is being prepared in the CMS.</p></div>' +
        '</section></div>';

    var galleryHtml = gallery.length
      ? '<section class="case-gallery"><div class="section-head"><div><span class="eyebrow">Full Gallery</span>' +
        '<h2>Visuals &amp; variations.</h2></div><p>' + gallery.length +
        (gallery.length === 1 ? ' piece' : ' pieces') + ' linked from published portfolio entries.</p></div>' +
        '<div class="masonry">' +
        gallery.map(function (entry, index) {
          var media = entry.media;
          var inner = media.type === 'video'
            ? '<video src="' + esc(media.file_path) + '" preload="metadata" muted playsinline></video><span class="play">Play video</span>'
            : '<img src="' + esc(media.thumb_path || media.file_path) + '" alt="' +
              esc(media.alt_text || entry.project.title || item.title) + '" loading="lazy">';
          return '<button class="masonry-item" type="button" data-index="' + index + '" aria-label="Open ' +
            esc(media.caption || entry.project.title || item.title) + '">' + inner +
            '<span class="caption"><span class="caption-title">' + esc(media.caption || entry.project.title || item.title) +
            '</span></span></button>';
        }).join('') + '</div></section>'
      : '';

    var related = caseStudies.filter(function (entry) {
      return Number(entry.id) !== Number(item.id);
    });
    var workLink = workLinkFor(item);

    var relatedHtml =
      '<section class="section"><div class="container" style="padding:0">' +
        '<div class="section-head"><div><span class="eyebrow">Related Projects</span><h2>Keep exploring.</h2></div>' +
        '<a class="back-button" href="' + workLink.href + '">' + esc(workLink.label) + '</a></div>' +
        (related.length
          ? '<div class="timeline">' + related.map(function (entry) {
              return '<a class="timeline-item" href="/project.html?slug=' + encodeURIComponent(entry.slug) + '">' +
                '<div><h3>' + esc(entry.title) + '</h3></div>' +
                '<div><p>' + esc(entry.summary || 'View the full case study.') + '</p></div>' +
                '<span class="dates">Read →</span></a>';
            }).join('') + '</div>'
          : '') +
      '</div></section>';

    var metaStrip = '<div class="container"><div class="case-meta-strip">' +
      metaCellsFor(item).map(function (pair) {
        return '<div class="case-meta-cell"><span>' + esc(pair[0]) + '</span><strong>' + esc(pair[1]) + '</strong></div>';
      }).join('') +
    '</div></div>';

    document.getElementById('case-main').innerHTML =
      '<article>' +
        '<section class="case-hero"><div class="container">' +
          '<nav class="breadcrumbs" aria-label="Breadcrumb" style="margin-bottom:20px">' +
            '<a href="/index.html#case-studies">Case Studies</a>' +
            '<span class="sep" aria-hidden="true">/</span>' +
            '<span class="current" aria-current="page">' + esc(item.title) + '</span>' +
          '</nav>' +
          '<span class="eyebrow">Case Study</span>' +
          '<h1>' + esc(item.title) + '</h1>' +
          (item.summary ? '<p>' + esc(item.summary) + '</p>' : '') +
        '</div></section>' +
        metaStrip +
        '<div class="container">' +
          coverHtml +
          sectionsHtml +
          galleryHtml +
          relatedHtml +
        '</div>' +
      '</article>';

    document.title = item.title + ' — Case Study — Shirish Adhikari';
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && item.summary) metaDesc.setAttribute('content', item.summary);

    var host = document.getElementById('case-main');
    host.addEventListener('click', function (event) {
      var tile = event.target.closest('[data-index]');
      if (!tile) return;
      openLightbox(Number(tile.getAttribute('data-index')));
    });
  }

  function showLightbox() {
    var entry = gallery[lightboxIndex];
    var media = entry.media;
    var stage = document.getElementById('lightbox-stage');
    var caption = document.getElementById('lightbox-caption');
    var box = document.getElementById('lightbox');

    stage.innerHTML = media.type === 'video'
      ? '<video src="' + esc(media.file_path) + '" controls playsinline preload="metadata"></video>'
      : '<img src="' + esc(Site.sizedSrc(media.file_path, 2000)) + '" alt="' + esc(media.alt_text || entry.project.title || '') + '">';

    var parts = [];
    if (gallery.length > 1) parts.push((lightboxIndex + 1) + ' / ' + gallery.length);
    if (media.caption) parts.push(media.caption);
    else if (media.alt_text) parts.push(media.alt_text);
    if (entry.project && entry.project.title) parts.push(entry.project.title);
    caption.textContent = parts.join(' — ');

    var multiple = gallery.length > 1;
    box.querySelector('[data-lb="prev"]').hidden = !multiple;
    box.querySelector('[data-lb="next"]').hidden = !multiple;
    box.classList.add('is-open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function openLightbox(index) {
    lastFocus = document.activeElement;
    lightboxIndex = index;
    showLightbox();
    var closeBtn = document.querySelector('#lightbox [data-lb="close"]');
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    var box = document.getElementById('lightbox');
    if (!box.classList.contains('is-open')) return;
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
    box.classList.remove('is-open');
    box.setAttribute('aria-hidden', 'true');
    document.getElementById('lightbox-stage').innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  function toggleFullscreen() {
    var box = document.getElementById('lightbox');
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } else if (box.requestFullscreen) {
      box.requestFullscreen().catch(function () {});
    }
  }

  function step(direction) {
    if (!gallery.length) return;
    lightboxIndex = (lightboxIndex + direction + gallery.length) % gallery.length;
    showLightbox();
  }

  function trapFocus(event) {
    var box = document.getElementById('lightbox');
    var focusable = Array.prototype.slice.call(
      box.querySelectorAll('button:not([hidden]), video[controls]')
    );
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function attachLightbox() {
    var box = document.getElementById('lightbox');
    box.addEventListener('click', function (event) {
      if (event.target === box) closeLightbox();
      var action = event.target.closest('[data-lb]');
      if (!action) return;
      var kind = action.getAttribute('data-lb');
      if (kind === 'close') closeLightbox();
      else if (kind === 'full') toggleFullscreen();
      else if (kind === 'prev') step(-1);
      else if (kind === 'next') step(1);
    });
    document.addEventListener('keydown', function (event) {
      if (!box.classList.contains('is-open')) return;
      if (event.key === 'Escape') closeLightbox();
      else if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'f' || event.key === 'F') toggleFullscreen();
      else if (event.key === 'Tab') trapFocus(event);
    });
    document.addEventListener('fullscreenchange', function () {
      var button = box.querySelector('[data-lb="full"]');
      if (button) {
        button.setAttribute('aria-label',
          document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
      }
    });
  }

  async function init() {
    await Site.ready;
    attachLightbox();

    var slug = new URLSearchParams(location.search).get('slug');
    var results;
    try {
      results = await Promise.all([
        Site.api('/api/case-studies'),
        Site.api('/api/projects'),
        Site.api('/api/categories')
      ]);
    } catch (err) {
      document.getElementById('case-main').innerHTML =
        '<div class="container"><p class="empty-state">Could not load this case study.</p></div>';
      return;
    }

    var caseStudies = results[0].caseStudies || [];
    var projects = results[1].projects || [];
    var categories = results[2].categories || [];
    var item = slug
      ? caseStudies.find(function (entry) { return entry.slug === slug; })
      : caseStudies[0];

    if (!item) {
      document.getElementById('case-main').innerHTML =
        '<div class="container"><p class="empty-state">Case study not found. ' +
        '<a href="/index.html#case-studies" style="color:var(--accent)">Back to case studies</a></p></div>';
      return;
    }

    render(caseStudies, projects, categories, item);
  }

  init();
})();
