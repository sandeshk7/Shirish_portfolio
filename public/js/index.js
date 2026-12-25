(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el && value) el.textContent = value;
  }

  /** Section title with its last word in the accent colour. */
  function setTitle(id, value) {
    var el = document.getElementById(id);
    if (!el || !value) return;
    var words = String(value).trim().split(/\s+/);
    var last = words.pop();
    el.innerHTML = esc(words.join(' ')) + ' <b>' + esc(last) + '</b>';
  }

  function paragraphs(text) {
    if (!text) return '';
    return String(text)
      .split(/\n{2,}|\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean)
      .map(function (line) { return '<p>' + esc(line) + '</p>'; })
      .join('');
  }

  function flattenNodes(nodes, out) {
    out = out || [];
    nodes.forEach(function (node) {
      out.push(node);
      if (node.children) flattenNodes(node.children, out);
    });
    return out;
  }

  function collectIds(node, set) {
    set.add(Number(node.id));
    (node.children || []).forEach(function (child) { collectIds(child, set); });
    return set;
  }

  function formatRange(item) {
    var start = item.start_date ? String(item.start_date) : '';
    var end = item.end_date ? String(item.end_date) : '';
    if (!start && !end) return '';
    if (start && end) return start + ' — ' + end;
    if (start) return start + ' — Present';
    return end;
  }

  function coverFor(project) {
    var media = project.media || [];
    if (!media.length) return null;
    return media.find(function (item) {
      return Number(item.id) === Number(project.cover_media_id);
    }) || media[0];
  }

  function splitHeadline(el) {
    if (!el) return;
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    var firstAccent = words.length - Math.max(1, Math.floor(words.length * 0.4));
    el.innerHTML = words.map(function (word, i) {
      return (i === firstAccent ? '<br>' : '') + '<span class="w' + (i >= firstAccent ? ' w--accent' : '') + '" aria-hidden="true"><span style="--i:' + i + '">' + esc(word) + '</span></span>';
    }).join(' ');
    el.classList.add('is-split');
  }

  /** Every project has its own block on the projects page. */
  function projectUrl(project) {
    return '/projects.html#' + encodeURIComponent(project.slug || '');
  }

  function allMedia(projects) {
    var out = [];
    projects.forEach(function (project) {
      (project.media || []).forEach(function (media) {
        if (media.type !== 'video') out.push({ project: project, media: media });
      });
    });
    return out;
  }

  /** Three finished pieces beside the headline, chosen by media id in the page. */
  function renderHeroWork(projects, tree) {
    var host = document.getElementById('hero-work');
    var items = allMedia(projects);
    if (!host || !items.length) return;
    var picks = String(host.getAttribute('data-picks') || '').split(',').map(Number);
    var chosen = picks.map(function (id) {
      return items.find(function (entry) { return Number(entry.media.id) === id; });
    }).filter(Boolean);
    items.forEach(function (entry) {
      if (chosen.length < 3 && chosen.indexOf(entry) === -1) chosen.push(entry);
    });
    var names = new Map();
    flattenNodes(tree).forEach(function (node) { names.set(Number(node.id), node.name); });
    host.innerHTML = chosen.map(function (entry, i) {
      return '<a href="' + projectUrl(entry.project) + '">' +
        '<img ' + Site.imgAttrs(entry.media.file_path, i ? '(max-width: 960px) 32vw, 19vw' : '(max-width: 960px) 64vw, 37vw', [480, 800, 1200]) +
        ' alt="' + esc(entry.media.alt_text || displayTitle(entry.project, names)) + '"' +
        (i ? '' : ' fetchpriority="high"') + ' decoding="async"></a>';
    }).join('');
  }

  function renderPosters(projects, tree) {
    var section = document.getElementById('posters');
    var track = document.getElementById('poster-strip');
    if (!section || !track) return;
    var items = allMedia(projects).slice(0, 16);
    if (!items.length) return;

    function tile(entry, hidden) {
      var href = projectUrl(entry.project);
      return '<a class="reel-item" href="' + href + '"' + (hidden ? ' tabindex="-1" aria-hidden="true"' : '') + '>' +
        '<img src="' + esc(entry.media.thumb_path || entry.media.file_path) + '" alt="' +
        (hidden ? '' : esc(entry.media.alt_text || entry.project.title)) + '" loading="lazy">' +
        '<span class="reel-cap">' + esc(entry.project.campaign_name || entry.project.title || '') + '</span></a>';
    }

    track.innerHTML = items.map(function (e) { return tile(e, false); }).join('');
    section.hidden = false;

    var count = document.getElementById('poster-count');
    function step() {
      var first = track.firstElementChild;
      return first.nextElementSibling ? first.nextElementSibling.offsetLeft - first.offsetLeft : first.offsetWidth;
    }
    function update() {
      var atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      var current = atEnd ? items.length : Math.min(items.length, Math.round(track.scrollLeft / step()) + 1);
      var text = current + ' / ' + items.length;
      if (count.textContent !== text) count.textContent = text;
    }
    track.addEventListener('scroll', update, { passive: true });
    section.querySelectorAll('[data-step]').forEach(function (button) {
      button.addEventListener('click', function () {
        track.scrollBy({ left: step() * Number(button.getAttribute('data-step')), behavior: 'smooth' });
      });
    });
    update();
  }

  function renderHero(settings, projects) {
    var headline = document.getElementById('hero-headline');
    if (headline && !headline.classList.contains('is-split')) {
      setText('hero-headline', settings.hero_headline);
      splitHeadline(headline);
    }
    setText('hero-description', settings.hero_description);
    setText('hero-role', settings.professional_title);


    var meta = [];
    if (settings.professional_title) meta.push(settings.professional_title);
    if (settings.location) meta.push(settings.location);
    if (settings.brand) meta.push(settings.brand);
    var metaHost = document.getElementById('hero-meta');
    if (metaHost) metaHost.innerHTML = meta.map(function (line) {
      return '<span>' + esc(line) + '</span>';
    }).join('');
  }

  function renderCategories(tree, projects) {
    var grid = document.getElementById('category-grid');
    if (!tree.length) {
      grid.innerHTML = '<p class="empty-state" style="grid-column:1/-1">Categories will appear here once added in the admin.</p>';
      return;
    }

    grid.innerHTML = tree.slice(0, 6).map(function (node, index) {
      var ids = collectIds(node, new Set());
      var inCat = projects.filter(function (project) {
        return ids.has(Number(project.category_id));
      });
      var count = inCat.length;
      return '<a class="category-card" href="/work.html#/' + encodeURIComponent(node.slug) + '">' +
        '<span class="index">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<h3>' + esc(node.name) + '</h3>' +
        '<div class="meta"><span>' + (count ? count + (count === 1 ? ' project' : ' projects') : '') + '</span>' +
        '<span class="arrow" aria-hidden="true">→</span></div>' +
      '</a>';
    }).join('');
  }

  function displayTitle(project, names) {
    return Site.displayTitle(project, names.get(Number(project.category_id)));
  }

  function renderFeatured(projects, tree) {
    var section = document.getElementById('projects');
    var grid = document.getElementById('featured-grid');
    var withMedia = projects.filter(function (project) {
      return (project.media || []).length;
    });
    var featured = withMedia.filter(function (project) { return project.is_featured; })
      .concat(withMedia.filter(function (project) { return !project.is_featured; }));
    if (!featured.length) return;

    var names = new Map();
    flattenNodes(tree).forEach(function (node) { names.set(Number(node.id), node.name); });

    grid.innerHTML = featured.slice(0, 4).map(function (project, index) {
      var cover = coverFor(project);
      var frame = cover.type === 'video'
        ? '<video src="' + esc(cover.file_path) + '" muted playsinline controls preload="metadata"></video>'
        : '<img ' + Site.imgAttrs(cover.file_path, '(max-width: 700px) 100vw, 45vw', [480, 800, 1200]) + ' alt="' + esc(cover.alt_text || project.title) + '" loading="lazy" decoding="async">';
      var href = projectUrl(project);
      return '<a class="featured-card" href="' + href + '">' +
        '<div class="frame">' + frame + '</div>' +
        '<div class="body"><span class="featured-index">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<h3>' + esc(displayTitle(project, names)) + '</h3>' +
        (displayTitle(project, names) === names.get(Number(project.category_id)) ? '' :
          '<span>' + esc(names.get(Number(project.category_id)) || project.year || 'View work') + '</span>') + '</div>' +
      '</a>';
    }).join('');

    section.hidden = false;
  }

  function renderServices(services) {
    var host = document.getElementById('service-groups');
    if (!services.length) {
      host.innerHTML = '<p class="empty-state">Services will appear here once published in the admin.</p>';
      return;
    }

    var groups = [];
    var byName = new Map();
    services.forEach(function (service) {
      var name = service.group || 'Services';
      if (!byName.has(name)) {
        var group = { name: name, items: [] };
        byName.set(name, group);
        groups.push(group);
      }
      byName.get(name).items.push(service);
    });

    host.innerHTML = groups.map(function (group) {
      return '<div class="service-group">' +
        '<h3 class="service-group-title">' + esc(group.name) + '</h3>' +
        '<div class="service-grid">' + group.items.map(function (service) {
          var initials = String(service.title || '').split(' ').map(function (word) {
            return word.charAt(0);
          }).join('').slice(0, 3).toUpperCase();
          var thumb = service.thumbnail
            ? '<img ' + Site.imgAttrs(service.thumbnail, '(max-width: 700px) 100vw, 30vw', [480, 800]) + ' alt="' + esc(service.title) + '" loading="lazy" decoding="async">'
            : '<span class="mono" aria-hidden="true">' + esc(initials) + '</span>';
          var desc = service.description || ('Scoped visual deliverables within ' + group.name + '.');
          return '<button class="service-card" type="button" data-service-id="' + service.id + '">' +
            '<div class="thumb">' + thumb + '</div>' +
            '<div class="body"><h3>' + esc(service.title) + '</h3>' +
            '<p>' + esc(desc) + '</p>' +
            '<span class="more">View details →</span></div>' +
          '</button>';
        }).join('') + '</div>' +
      '</div>';
    }).join('');

    host.addEventListener('click', function (event) {
      var card = event.target.closest('[data-service-id]');
      if (!card) return;
      var service = services.find(function (item) {
        return Number(item.id) === Number(card.getAttribute('data-service-id'));
      });
      if (service) openService(service);
    });
  }

  var lastModalFocus = null;

  function openService(service) {
    var modal = document.getElementById('service-modal');
    var body = document.getElementById('service-modal-body');
    var deliverables = Site.toLines(service.deliverables);
    var useCases = Site.toLines(service.use_cases);

    lastModalFocus = document.activeElement;

    body.innerHTML =
      '<span class="eyebrow">' + esc(service.group || 'Service') + '</span>' +
      '<h2 id="service-modal-title">' + esc(service.title) + '</h2>' +
      '<p>' + esc(service.description || '') + '</p>' +
      (deliverables.length
        ? '<h3 style="margin-top:22px">Deliverables</h3><ul>' +
          deliverables.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>'
        : '') +
      (useCases.length
        ? '<h3 style="margin-top:22px">Typical use cases</h3><ul>' +
          useCases.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>'
        : '') +
      '<div class="hero-actions">' +
        '<a class="button" href="' + esc(Site.startUrl(service)) + '">Request a project</a>' +
        '<a class="button ghost" href="/service-detail.html?slug=' + encodeURIComponent(service.slug) + '">Full service page</a>' +
      '</div>';

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    var closeBtn = modal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(restoreFocus) {
    var modal = document.getElementById('service-modal');
    if (!modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (restoreFocus !== false && lastModalFocus && typeof lastModalFocus.focus === 'function') {
      lastModalFocus.focus();
    }
    lastModalFocus = null;
  }

  function renderAbout(settings) {
    setTitle('about-headline', settings.about_headline);
    var portrait = document.getElementById('about-portrait');
    if (portrait && settings.about_portrait) {
      portrait.innerHTML = '<img ' + Site.imgAttrs(settings.about_portrait, '(max-width: 960px) 100vw, 40vw', [480, 800, 1200]) + ' alt="' +
        esc(settings.name || 'Portrait') + '" loading="lazy" style="width:100%;height:100%;object-fit:cover">';
    }
    var host = document.getElementById('about-text');
    var text = settings.about_text;
    if (!text) {
      var fallback = [];
      if (settings.professional_title) {
        fallback.push('I am a ' + settings.professional_title.toLowerCase() + ' based in ' +
          (settings.location || 'Kathmandu, Nepal') + '.');
      }
      fallback.push('My work spans social media design, brand identity, print, promotional design, and motion graphics, with an emphasis on clear typography and considered visual systems.');
      host.innerHTML = paragraphs(fallback.join('\n'));
    } else {
      host.innerHTML = paragraphs(text);
    }

    var facts = [];
    if (settings.location) facts.push(['Location', settings.location]);
    if (settings.professional_title) facts.push(['Focus', settings.professional_title]);
    if (settings.brand) facts.push(['Brand', settings.brand]);
    if (settings.availability_text) facts.push(['Availability', settings.availability_text]);
    document.getElementById('about-facts').innerHTML = facts.map(function (pair) {
      return '<div>' + esc(pair[0]) + '<strong>' + esc(pair[1]) + '</strong></div>';
    }).join('');
  }

  function renderExperience(experience) {
    var host = document.getElementById('timeline');
    if (!experience.length) {
      host.innerHTML = '<p class="empty-state">Experience will appear here once added in the admin.</p>';
      return;
    }
    host.innerHTML = experience.map(function (item) {
      var dates = formatRange(item);
      return '<div class="timeline-item">' +
        '<div><h3>' + esc(item.company || '') + '</h3></div>' +
        '<div><span class="role">' + esc(item.role || '') + '</span>' +
          (item.description ? '<p style="margin-top:8px">' + esc(item.description) + '</p>' : '') + '</div>' +
        '<span class="dates">' + esc(dates) + '</span>' +
      '</div>';
    }).join('');
  }

  var TOOL_MARKS = { 'adobe photoshop': 'Ps', 'adobe illustrator': 'Ai', 'adobe after effects': 'Ae', 'adobe premiere pro': 'Pr', 'davinci resolve': 'Dr' };

  function toolMark(tool) {
    if (tool.toLowerCase() === 'figma') {
      return '<svg viewBox="0 0 24 36"><path fill="#f24e1e" d="M6 0h6v12H6A6 6 0 0 1 6 0z"/><path fill="#ff7262" d="M12 0h6a6 6 0 0 1 0 12h-6z"/><path fill="#a259ff" d="M6 12h6v12H6a6 6 0 0 1 0-12z"/><circle fill="#1abcfe" cx="18" cy="18" r="6"/><path fill="#0acf83" d="M6 24h6v6a6 6 0 1 1-6-6z"/></svg>';
    }
    return esc(TOOL_MARKS[tool.toLowerCase()] || tool.slice(0, 2));
  }

  function renderClients(clients) {
    var section = document.querySelector('.panel--clients');
    var named = clients.filter(function (client) { return client.slug !== 'other-clients'; });
    if (!section) return;
    if (!named.length) {
      section.hidden = true;
      return;
    }
    document.getElementById('clients-list').innerHTML = named.map(function (client) {
      return '<li>' + esc(client.name) + '</li>';
    }).join('');
  }

  function renderToolkit(settings) {
    var tools = Site.toLines(settings.toolkit);
    var skills = Site.toLines(settings.core_skills);
    document.getElementById('toolkit-list').innerHTML = tools.map(function (tool) {
      return '<li data-tool="' + esc(tool.toLowerCase()) + '"><span aria-hidden="true">' + toolMark(tool) + '</span>' + esc(tool.replace(/^Adobe /, '')) + '</li>';
    }).join('');
    document.getElementById('skill-list').innerHTML = skills.map(function (skill) {
      return '<li>' + esc(skill) + '</li>';
    }).join('');
  }

  function renderCaseStudies(caseStudies) {
    var host = document.getElementById('case-list');
    if (!caseStudies.length) {
      host.innerHTML = '<p class="empty-state">Case studies will appear here once published in the admin.</p>';
      return;
    }
    host.innerHTML = caseStudies.map(function (item) {
      return '<a class="timeline-item" href="/project.html?slug=' + encodeURIComponent(item.slug) + '">' +
        '<div><h3>' + esc(item.title) + '</h3></div>' +
        '<div><p>' + esc(item.summary || 'View the full case study.') + '</p></div>' +
        '<span class="dates">Read case study</span>' +
      '</a>';
    }).join('');
  }

  function renderContact(settings) {
    setTitle('contact-headline', settings.contact_headline);
    setText('contact-sub', settings.contact_intro);
    Site.renderContactList(settings);
  }

  async function init() {
    var settings = await Site.ready;
    renderHero(settings, []);
    renderAbout(settings);
    renderToolkit(settings);
    renderContact(settings);
    Site.api('/api/clients')
      .then(function (data) { renderClients(data.clients || []); })
      .catch(function () { /* the section stays hidden */ });

    var results;
    try {
      results = await Promise.all([
        Site.api('/api/categories'),
        Site.api('/api/projects'),
        Site.api('/api/services'),
        Site.api('/api/experience'),
        Site.api('/api/case-studies')
      ]);
    } catch (err) {
      document.getElementById('category-grid').innerHTML =
        '<p class="empty-state" style="grid-column:1/-1">Could not load portfolio data.</p>';
      return;
    }

    var tree = results[0].categories || [];
    var projects = results[1].projects || [];
    var services = results[2].services || [];
    var experience = results[3].experience || [];
    var caseStudies = results[4].caseStudies || [];

    Site.posters = allMedia(projects);
    document.dispatchEvent(new CustomEvent('posters:ready'));
    renderHero(settings, projects);
    renderHeroWork(projects, tree);
    renderPosters(projects, tree);
    renderCategories(tree, projects);
    renderFeatured(projects, tree);
    renderServices(services);
    renderExperience(experience);
    renderCaseStudies(caseStudies);

    var modal = document.getElementById('service-modal');
    modal.addEventListener('click', function (event) {
      if (event.target === modal || event.target.hasAttribute('data-close-modal')) {
        closeModal();
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeModal();
    });
  }

  init();
})();
