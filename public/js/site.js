(function () {
  'use strict';

  var settingsPromise = null;
  var REDUCED_MOTION = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------------
     Utilities
     --------------------------------------------------------------------- */

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // The server sends the page's content with it (server/lib/pages.js)
  var pageData = {};
  try {
    pageData = JSON.parse(document.getElementById('page-data').textContent);
  } catch (err) { /* opened without the server's data: fetch it below */ }

  async function api(path, options) {
    var included = !options && pageData[path.replace('/api/', '')];
    if (included) return included;
    var response = await fetch(path, options);
    var data = null;
    try {
      data = await response.json();
    } catch (err) {
      data = null;
    }
    if (!response.ok) {
      throw new Error((data && data.error) || 'Request failed (' + response.status + ')');
    }
    return data;
  }

  function getSettings() {
    if (!settingsPromise) {
      settingsPromise = api('/api/settings')
        .then(function (data) { return data.settings || {}; })
        .catch(function () { return {}; });
    }
    return settingsPromise;
  }

  function toLines(value) {
    if (Array.isArray(value)) {
      return value.map(function (item) { return String(item).trim(); }).filter(Boolean);
    }
    if (typeof value === 'string') {
      return value.split(/\r?\n|,/).map(function (item) { return item.trim(); }).filter(Boolean);
    }
    return [];
  }

  /* A one-to-three letter working title ("SM") reads as a mistake to visitors,
     so the category name stands in until the project gets a real title. */
  function displayTitle(project, categoryName) {
    var title = String(project.campaign_name || project.title || '').trim();
    return title.length > 3 ? title : categoryName || title;
  }

  function isTruthy(value) {
    return value === true || value === 'true' || value === 1 || value === '1';
  }

  function socialUrl(kind, value) {
    var raw = String(value || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    var handle = raw.replace(/^@/, '');
    if (kind === 'instagram') return 'https://instagram.com/' + handle;
    if (kind === 'behance') return 'https://behance.net/' + handle;
    if (kind === 'linkedin') return 'https://linkedin.com/in/' + handle;
    if (kind === 'facebook') return 'https://facebook.com/' + handle;
    if (kind === 'whatsapp') {
      var digits = raw.replace(/\D/g, '');
      return digits ? 'https://wa.me/' + digits : '';
    }
    return raw;
  }

  /* ---------------------------------------------------------------------
     Responsive images — uploaded images are served at fixed widths as WebP
     by the server's /img/<width>/ route; anything else is used as-is.
     --------------------------------------------------------------------- */

  var RESIZABLE = /^\/uploads\/(images\/[A-Za-z0-9_\-\/]+\.(?:png|jpe?g|webp))$/i;

  function sizedSrc(url, width) {
    var match = RESIZABLE.exec(String(url || ''));
    return match ? '/img/' + width + '/' + match[1] : String(url || '');
  }

  /** src/srcset/sizes attribute string for an <img>. */
  function imgAttrs(url, sizes, widths) {
    var list = widths || [480, 800, 1200, 1600];
    var match = RESIZABLE.exec(String(url || ''));
    if (!match) return 'src="' + escapeHtml(url) + '"';
    var set = list.map(function (w) { return '/img/' + w + '/' + match[1] + ' ' + w + 'w'; }).join(', ');
    var fallback = list[Math.min(list.length - 1, 2)];
    return 'src="' + escapeHtml(sizedSrc(url, fallback)) + '" srcset="' + escapeHtml(set) +
      '" sizes="' + escapeHtml(sizes || '100vw') + '"';
  }

  var SOCIAL_ICONS = {
    facebook: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v6h4v-6h3l1-4h-4V8z"/>',
    linkedin: '<path d="M4 9h4v11H4zM6 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h3.8v1.6c.6-1 1.9-1.9 3.7-1.9 3.4 0 4.5 2 4.5 5.4V20h-4v-5.2c0-1.4-.1-2.9-2-2.9s-2.1 1.4-2.1 2.8V20H10z"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2"/>',
    whatsapp: '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm0 1.8a7.2 7.2 0 1 1-3.7 13.4l-.3-.2-2.7.7.7-2.6-.2-.3A7.2 7.2 0 0 1 12 4.8zm-3 3.4c-.2 0-.5 0-.7.3-.3.3-1 1-1 2.3s1 2.7 1.2 2.9c.1.2 2 3.1 4.9 4.3 2.4.9 2.9.8 3.4.7.5 0 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4l-.5-.3-1.8-.9c-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.5-1.4-1.8-.2-.3 0-.4.1-.5l.4-.5.3-.5v-.5l-.8-2c-.2-.5-.4-.5-.6-.5H9z"/>',
    behance: '<path d="M3 6h5.5c2 0 3.3 1 3.3 2.7 0 1.1-.6 1.9-1.5 2.3 1.3.3 2 1.3 2 2.7 0 2-1.5 3.3-3.8 3.3H3zm2.4 2v2.6h2.8c.8 0 1.3-.5 1.3-1.3S9 8 8.2 8zm0 4.5v2.9h3c.9 0 1.5-.6 1.5-1.5s-.6-1.4-1.5-1.4zM15 7h5v1.3h-5zm2.6 2.5c2.4 0 3.7 1.7 3.6 4.3h-5.3c.1 1.2.8 1.8 1.8 1.8.7 0 1.2-.3 1.4-.8h2c-.4 1.6-1.7 2.5-3.5 2.5-2.3 0-3.8-1.6-3.8-3.9s1.5-3.9 3.8-3.9zm-1.6 3h3.2c-.1-1-.7-1.5-1.6-1.5s-1.5.6-1.6 1.5z"/>',
    email: '<path d="M3 5h18v14H3zm2 2v.5l7 4.5 7-4.5V7zm0 2.9V17h14V9.9l-7 4.5z"/>'
  };

  var SOCIAL_ORDER = [
    ['facebook', 'Facebook'],
    ['linkedin', 'LinkedIn'],
    ['instagram', 'Instagram'],
    ['whatsapp', 'WhatsApp'],
    ['behance', 'Behance']
  ];

  /** Social profiles that have a value in settings, in display order. */
  function socialLinks(settings) {
    var out = [];
    SOCIAL_ORDER.forEach(function (entry) {
      var url = socialUrl(entry[0], settings['social_' + entry[0]]);
      if (url) out.push({ kind: entry[0], label: entry[1], url: url });
    });
    return out;
  }

  /** Email, social profiles and availability, for #contact-list. */
  function renderContactList(settings) {
    var rows = [];
    if (settings.contact_email) {
      rows.push('<a href="mailto:' + escapeHtml(settings.contact_email) + '"><span>Email</span>' +
        escapeHtml(settings.contact_email) + '</a>');
    }
    socialLinks(settings).forEach(function (link) {
      var shown = link.kind === 'instagram'
        ? '@' + String(settings.social_instagram).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '')
        : link.kind === 'whatsapp' ? 'Message on WhatsApp' : 'View profile';
      rows.push('<a class="contact-social" href="' + escapeHtml(link.url) + '" target="_blank" rel="noopener"><span>' +
        socialIcon(link.kind) + link.label + '</span>' + escapeHtml(shown) + '</a>');
    });
    if (settings.availability_text) {
      rows.push('<div><span>Availability</span>' + escapeHtml(settings.availability_text) + '</div>');
    }
    document.getElementById('contact-list').innerHTML = rows.join('') ||
      '<div><span>Email</span>Add a contact email in the admin</div>';
  }

  function contactProjectType(service) {
    var group = String(service.group || '').toLowerCase();
    var title = String(service.title || '').toLowerCase();
    if (title.indexOf('social media') !== -1) return 'Social Media Design';
    if (title.indexOf('campaign') !== -1) return 'Campaign Design';
    if (group.indexOf('motion') !== -1) return 'Motion Graphics';
    if (group.indexOf('brand') !== -1) return 'Brand Identity';
    if (group.indexOf('print') !== -1) return 'Print & Promotional Design';
    if (group.indexOf('digital') !== -1) return 'Campaign Design';
    return 'Other';
  }

  /** Link to the project form with the type and service already filled in. */
  function startUrl(service) {
    return '/start-project.html?project_type=' + encodeURIComponent(contactProjectType(service)) +
      '&service=' + encodeURIComponent(service.title || '');
  }

  /** Starting price from the admin; clearing it there hides the price blocks. */
  function renderPrice(settings) {
    if (settings.starting_price === undefined) return;
    var price = String(settings.starting_price || '').trim();
    document.querySelectorAll('[data-price]').forEach(function (el) { el.textContent = price; });
    document.querySelectorAll('[data-price-block]').forEach(function (el) { el.hidden = !price; });
  }

  function socialIcon(kind) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
      (SOCIAL_ICONS[kind] || '') + '</svg>';
  }

  /** Round icon buttons, one per filled-in profile. */
  function socialIconsHtml(settings) {
    return socialLinks(settings).map(function (s) {
      return '<a class="social-icon social-icon--' + s.kind + '" href="' + escapeHtml(s.url) +
        '" target="_blank" rel="noopener" aria-label="' + s.label + '" title="' + s.label + '">' +
        socialIcon(s.kind) + '</a>';
    }).join('');
  }

  /* ---------------------------------------------------------------------
     Reveal on scroll
     --------------------------------------------------------------------- */

  var revealObserver = null;

  function observeReveals(root) {
    if (REDUCED_MOTION || !window.IntersectionObserver) return;
    if (!revealObserver) {
      document.documentElement.classList.add('js-reveal');
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    }
    (root || document).querySelectorAll('[data-reveal]:not(.is-in)').forEach(function (el) {
      revealObserver.observe(el);
    });
  }

  /* ---------------------------------------------------------------------
     Header + footer
     --------------------------------------------------------------------- */

  /** Monogram plate built from the initials of the name set in the admin. */
  function monogram(name) {
    var parts = String(name || 'S').trim().toUpperCase().split(/\s+/);
    var initials = parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '');
    return '<svg class="monogram" viewBox="0 0 48 36" aria-hidden="true" focusable="false">' +
      '<path d="M11 0h34a3 3 0 0 1 2.900 3.700l-7 30A3 3 0 0 1 38 36H3a3 3 0 0 1-2.900-3.700l8-30A3 3 0 0 1 11 0z"/>' +
      '<text x="24" y="27.500" text-anchor="middle">' + escapeHtml(initials) + '</text></svg>';
  }

  function renderHeader(settings) {
    var host = document.getElementById('site-header');
    if (!host) return;

    var page = document.body.getAttribute('data-page') || 'home';
    var cvUrl = String(settings.cv_url || '').trim();
    var wordmark = String(settings.name || 'SHIRISH').trim().split(/\s+/)[0].toUpperCase() || 'SHIRISH';
    var onHome = page === 'home';
    var homeHref = onHome ? '' : '/index.html';

    function link(href, label, key) {
      return '<a href="' + href + '" data-nav="' + key + '"' +
        (page === key ? ' aria-current="page"' : '') + '>' + label + '</a>';
    }

    host.innerHTML =
      '<header class="site-header">' +
        '<div class="container header-inner">' +
          '<a class="wordmark" href="/index.html" aria-label="' + escapeHtml(wordmark) + ' — home">' +
            monogram(settings.name) + '<b>' + escapeHtml(settings.name || 'Shirish Adhikari') + '</b></a>' +
          '<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav">Menu</button>' +
          '<nav class="main-nav" id="main-nav" aria-label="Primary">' +
            link('/index.html', 'Home', 'home') +
            link(homeHref + '#about', 'About', 'about') +
            link(homeHref + '#experience', 'Experience', 'experience') +
            link('/projects.html', 'Projects', 'work') +
            link(homeHref + '#toolkit', 'Skills', 'skills') +
            link('/services.html', 'Services', 'services') +
            link(homeHref + '#contact', 'Contact', 'contact') +
            '<a class="nav-cv" id="cv-link" href="' + (cvUrl ? escapeHtml(cvUrl) : '#') + '"' +
              (cvUrl ? ' target="_blank" rel="noopener" download' : ' aria-disabled="true" tabindex="-1"') +
              '>Download CV</a>' +
          '</nav>' +
          (isTruthy(settings.available_for_freelance) && settings.availability_text
            ? '<span class="availability header-status">' + escapeHtml(settings.availability_text) + '</span>' : '') +
        '</div>' +
      '</header>';

    var toggle = host.querySelector('.nav-toggle');
    function setNavOpen(open) {
      document.body.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Close' : 'Menu';
    }

    toggle.addEventListener('click', function () {
      setNavOpen(!document.body.classList.contains('nav-open'));
    });

    host.querySelectorAll('.main-nav a').forEach(function (anchor) {
      anchor.addEventListener('click', function () { setNavOpen(false); });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
        setNavOpen(false);
        toggle.focus();
      }
    });

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        document.body.classList.toggle('is-scrolled', window.scrollY > 8);
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function renderFooter(settings) {
    var host = document.getElementById('site-footer');
    if (!host) return;

    var links = socialLinks(settings).map(function (link) {
      return '<a href="' + escapeHtml(link.url) + '" target="_blank" rel="noopener">' + link.label + '</a>';
    });
    var email = settings.contact_email
      ? '<a class="footer-email" href="mailto:' + escapeHtml(settings.contact_email) + '">' +
          socialIcon('email') + '<span>' + escapeHtml(settings.contact_email) + '</span></a>'
      : '';

    var year = new Date().getFullYear();
    var name = settings.name || 'Shirish Adhikari';

    host.innerHTML =
      '<footer class="site-footer">' +
        '<div class="container">' +
          '<div class="footer-top">' +
            '<h3>' + escapeHtml(settings.contact_headline || "Let's create something meaningful.") + '</h3>' +
            '<div class="footer-cta">' +
              '<a class="button" href="' + '/start-project.html' + '">Start a project</a>' +
              '<p class="footer-price" data-price-block>Designs from <span data-price>Rs 999</span></p>' +
              email +
            '</div>' +
          '</div>' +
          '<div class="footer-row">' + monogram(name) +
            '<span class="footer-note">' + escapeHtml(settings.footer_note || settings.professional_title || '') + '</span>' +
            '<nav class="footer-links" aria-label="Social profiles">' + links.join('<span aria-hidden="true">/</span>') + '</nav>' +
          '</div>' +
          '<div class="footer-bottom">' +
            '<span>© ' + year + ' ' + escapeHtml(name) + '</span>' +
            '<span>' + escapeHtml(settings.location || 'Kathmandu, Nepal') + '</span>' +
            '<span>' + escapeHtml(settings.brand || 'shirishcreates') + '</span>' +
          '</div>' +
        '</div>' +
      '</footer>';
  }

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */

  // Left over from the removed style switcher
  try { localStorage.removeItem('site-theme'); } catch (err) { /* private mode */ }

  observeReveals(document);

  var ready = getSettings().then(function (settings) {
    renderHeader(settings);
    renderFooter(settings);
    renderPrice(settings);

    var home = document.body.getAttribute('data-page') === 'home';
    if (home && settings.site_title) document.title = settings.site_title;
    if (home && settings.meta_description) {
      var meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', settings.meta_description);
      var og = document.querySelector('meta[property="og:description"]');
      if (og) og.setAttribute('content', settings.meta_description);
    }

    return settings;
  });

  window.Site = {
    api: api,
    escapeHtml: escapeHtml,
    getSettings: getSettings,
    toLines: toLines,
    displayTitle: displayTitle,
    renderContactList: renderContactList,
    startUrl: startUrl,
    isTruthy: isTruthy,
    socialUrl: socialUrl,
    sizedSrc: sizedSrc,
    imgAttrs: imgAttrs,
    socialLinks: socialLinks,
    socialIcon: socialIcon,
    socialIconsHtml: socialIconsHtml,
    observeReveals: observeReveals,
    ready: ready
  };
})();
