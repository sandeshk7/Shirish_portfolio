(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'group';
  }

  function renderService(service, allServices) {
    var root = document.getElementById('service-detail-root');
    var groupName = service.group || 'Services';
    var groupSlug = slugify(groupName);
    var initials = String(service.title || '').split(' ').map(function (word) {
      return word.charAt(0);
    }).join('').slice(0, 3).toUpperCase();

    var previewHtml = service.thumbnail
      ? '<img ' + Site.imgAttrs(service.thumbnail, '(max-width: 960px) 100vw, 50vw') + ' alt="' + esc(service.title) + '">'
      : '<div class="service-preview-placeholder"><span>' + esc(initials) + '</span>' +
        '<small>' + esc(groupName) + '</small></div>';

    var deliverables = Site.toLines(service.deliverables);
    var useCases = Site.toLines(service.use_cases);

    var deliverablesHtml = deliverables.length
      ? '<ul>' + deliverables.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>'
      : '<p class="muted" style="font-size:14px">Deliverable formats and variations are defined together based on the project brief.</p>';

    var useCasesHtml = useCases.length
      ? '<ul>' + useCases.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>'
      : '<p class="muted" style="font-size:14px">Adapted for digital, print, or campaign rollouts as required.</p>';

    var description = service.description ||
      ('Structured ' + service.title.toLowerCase() + ' tailored to your brand guidelines and communication goals.');

    var contactHref = esc(Site.startUrl(service));

    var related = allServices.filter(function (item) {
      return Number(item.id) !== Number(service.id) && item.group === service.group;
    }).slice(0, 4);

    var relatedHtml = related.length
      ? '<section class="section" style="border-bottom:0">' +
          '<div class="section-head"><div><span class="eyebrow">' + esc(groupName) + '</span>' +
          '<h2>Related services.</h2></div><a class="back-button" href="/services.html?group=' +
          encodeURIComponent(groupSlug) + '">All ' + esc(groupName) + '</a></div>' +
          '<div class="service-grid">' + related.map(function (item) {
            var itemInitials = String(item.title || '').split(' ').map(function (w) { return w.charAt(0); }).join('').slice(0, 3).toUpperCase();
            var thumb = item.thumbnail
              ? '<img ' + Site.imgAttrs(item.thumbnail, '(max-width: 700px) 100vw, 33vw', [480, 800]) + ' alt="' + esc(item.title) + '" loading="lazy" decoding="async">'
              : '<span class="mono" aria-hidden="true">' + esc(itemInitials) + '</span>';
            return '<a class="service-card" href="/service-detail.html?slug=' + encodeURIComponent(item.slug) + '">' +
              '<div class="thumb">' + thumb + '</div>' +
              '<div class="body"><h3>' + esc(item.title) + '</h3>' +
              '<span class="more">View Service Details →</span></div></a>';
          }).join('') + '</div>' +
        '</section>'
      : '';

    root.innerHTML =
      '<div style="padding-top:28px">' +
        '<nav class="breadcrumbs" aria-label="Breadcrumb">' +
          '<a href="/services.html">Services</a>' +
          '<span class="sep" aria-hidden="true">/</span>' +
          '<a href="/services.html?group=' + encodeURIComponent(groupSlug) + '">' + esc(groupName) + '</a>' +
          '<span class="sep" aria-hidden="true">/</span>' +
          '<span class="current" aria-current="page">' + esc(service.title) + '</span>' +
        '</nav>' +
      '</div>' +
      '<article class="service-detail-grid">' +
        '<div class="service-preview">' + previewHtml + '</div>' +
        '<div class="service-detail-copy">' +
          '<span class="eyebrow">' + esc(groupName) + '</span>' +
          '<h1>' + esc(service.title) + '</h1>' +
          '<p class="service-detail-lead">' + esc(description) + '</p>' +
          '<div class="detail-lists">' +
            '<div class="detail-list"><h2>Deliverables</h2>' + deliverablesHtml + '</div>' +
            '<div class="detail-list"><h2>Typical Use Cases</h2>' + useCasesHtml + '</div>' +
          '</div>' +
          '<div class="hero-actions">' +
            '<a class="button" href="' + contactHref + '">Request a Project</a>' +
            '<a class="button ghost" href="/services.html">Back to Catalogue</a>' +
          '</div>' +
        '</div>' +
      '</article>' +
      relatedHtml;

    document.title = service.title + ' — Services — Shirish Adhikari';
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', description);
  }

  async function init() {
    await Site.ready;
    var params = new URLSearchParams(window.location.search);
    var slug = params.get('slug');
    var id = params.get('id');

    var services = [];
    try {
      var data = await Site.api('/api/services');
      services = (data.services || []).filter(function (s) {
        return s.is_published !== false && s.is_published !== 'false';
      });
    } catch (err) {
      document.getElementById('service-detail-root').innerHTML =
        '<p class="empty-state" style="margin:48px 0">Could not load service details.</p>';
      return;
    }

    var service = services.find(function (item) {
      if (slug && item.slug === slug) return true;
      if (id && Number(item.id) === Number(id)) return true;
      return false;
    }) || (!slug && !id ? services[0] : null);

    if (!service) {
      document.getElementById('service-detail-root').innerHTML =
        '<div class="empty-state" style="margin:48px 0">' +
          '<p>Service not found.</p>' +
          '<p><a href="/services.html" style="color:var(--accent)">Return to the service catalogue</a></p>' +
        '</div>';
      return;
    }

    renderService(service, services);
  }

  init();
})();
