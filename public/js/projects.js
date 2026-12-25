/* All projects: one block per published project, with its pieces and a viewer. */
(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;
  var MAX_TILES = 5;
  var projects = [];
  var names = new Map();
  var active = '';

  function walk(nodes, root) {
    nodes.forEach(function (node) {
      var top = root || node;
      names.set(Number(node.id), { name: node.name, root: top.slug, rootName: top.name });
      walk(node.children || [], top);
    });
  }

  function categoryOf(project) {
    return names.get(Number(project.category_id)) || { name: '', root: '', rootName: '' };
  }

  function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
  }

  function tile(project, media, index, total) {
    var title = Site.displayTitle(project, categoryOf(project).name);
    var more = index === MAX_TILES - 1 && total > MAX_TILES ? total - MAX_TILES : 0;
    var inner = media.type === 'video'
      ? '<video src="' + esc(media.file_path) + '" muted playsinline preload="metadata"></video><span class="tile-play" aria-hidden="true">Play</span>'
      : '<img ' + Site.imgAttrs(media.file_path, '(max-width: 760px) 50vw, 25vw', [480, 800]) + ' alt="' +
        esc(media.alt_text || '') + '" loading="lazy" decoding="async">';
    return '<button class="project-tile" type="button" data-project="' + project.id + '" data-item="' + index + '" aria-label="' +
      esc('Open ' + title + ', piece ' + (index + 1) + ' of ' + total) + '">' + inner +
      (more ? '<span class="tile-more">+' + more + '</span>' : '') + '</button>';
  }

  function block(project) {
    var category = categoryOf(project).name;
    var title = Site.displayTitle(project, category);
    var media = project.media || [];
    var meta = [title === category ? '' : category, project.year, plural(media.length, 'piece')].filter(Boolean);
    return '<section class="project-block" id="' + esc(project.slug) + '" aria-labelledby="p-' + project.id + '">' +
      '<div class="project-head"><h2 id="p-' + project.id + '">' + esc(title) + '</h2>' +
        '<p>' + esc(meta.join(' · ')) + '</p></div>' +
      (project.description ? '<p class="project-desc">' + esc(project.description) + '</p>' : '') +
      (media.length
        ? '<div class="project-tiles" style="--n:' + Math.max(3, Math.min(MAX_TILES, media.length)) + '">' +
          media.slice(0, MAX_TILES).map(function (m, i) { return tile(project, m, i, media.length); }).join('') + '</div>'
        : '<p class="muted">Images for this project are on the way.</p>') +
    '</section>';
  }

  function render() {
    var shown = projects.filter(function (project) { return !active || categoryOf(project).root === active; });
    var pieces = shown.reduce(function (sum, project) { return sum + (project.media || []).length; }, 0);
    document.getElementById('projects-list').innerHTML = shown.map(block).join('') ||
      '<p class="empty-state container">Projects will appear here once they are published.</p>';
    document.getElementById('projects-count').textContent =
      plural(shown.length, 'project') + ' · ' + plural(pieces, 'piece');
  }

  function renderFilter() {
    var roots = new Map();
    projects.forEach(function (project) {
      var category = categoryOf(project);
      if (category.root) roots.set(category.root, category.rootName);
    });
    if (roots.size < 2) return;
    var host = document.getElementById('projects-filter');
    var options = [['', 'All projects']].concat(Array.from(roots));
    host.innerHTML = options.map(function (option) {
      return '<button class="work-cat' + (option[0] === active ? ' is-active' : '') + '" type="button" data-filter="' +
        esc(option[0]) + '" aria-pressed="' + (option[0] === active) + '">' + esc(option[1]) + '</button>';
    }).join('');
    host.addEventListener('click', function (event) {
      var button = event.target.closest('[data-filter]');
      if (!button) return;
      active = button.getAttribute('data-filter');
      host.querySelectorAll('[data-filter]').forEach(function (el) {
        el.classList.toggle('is-active', el === button);
        el.setAttribute('aria-pressed', String(el === button));
      });
      render();
    });
  }

  function renderCases(items) {
    if (!items.length) return;
    document.getElementById('project-cases-list').innerHTML = items.map(function (item) {
      return '<a class="project-case" href="/project.html?slug=' + encodeURIComponent(item.slug) + '">' +
        '<h3>' + esc(item.title) + '</h3><p>' + esc(item.summary || '') + '</p>' +
        '<span>Read case study <i aria-hidden="true">→</i></span></a>';
    }).join('');
    document.getElementById('project-cases').hidden = false;
  }

  /* Viewer ---------------------------------------------------------------- */
  var box = document.getElementById('lightbox');
  var view = { project: null, index: 0, from: null };

  function show() {
    var media = view.project.media;
    var item = media[view.index];
    var title = Site.displayTitle(view.project, categoryOf(view.project).name);
    document.getElementById('lightbox-stage').innerHTML = item.type === 'video'
      ? '<video src="' + esc(item.file_path) + '" controls playsinline preload="metadata"></video>'
      : '<img src="' + esc(Site.sizedSrc(item.file_path, 2000)) + '" alt="' + esc(item.alt_text || title) + '">';
    document.getElementById('lightbox-caption').textContent =
      [(view.index + 1) + ' / ' + media.length, item.caption || title].join(' — ');
    box.querySelector('[data-lb="prev"]').hidden = box.querySelector('[data-lb="next"]').hidden = media.length < 2;
  }

  function open(project, index, from) {
    view = { project: project, index: index, from: from };
    show();
    box.classList.add('is-open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    box.querySelector('[data-lb="close"]').focus();
  }

  function close() {
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    box.classList.remove('is-open');
    box.setAttribute('aria-hidden', 'true');
    document.getElementById('lightbox-stage').innerHTML = '';
    document.body.style.overflow = '';
    if (view.from) view.from.focus();
  }

  function step(by) {
    var total = view.project.media.length;
    view.index = (view.index + by + total) % total;
    show();
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    else if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
  }

  var ACTIONS = { close: close, full: fullscreen, prev: function () { step(-1); }, next: function () { step(1); } };

  box.addEventListener('click', function (event) {
    var button = event.target.closest('[data-lb]');
    if (button) ACTIONS[button.getAttribute('data-lb')]();
    else if (event.target === box || event.target.id === 'lightbox-stage') close();
  });

  document.addEventListener('keydown', function (event) {
    if (!box.classList.contains('is-open')) return;
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'Tab') {
      var stops = Array.from(box.querySelectorAll('button:not([hidden]), video[controls]'));
      var edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    }
  });

  document.getElementById('projects-list').addEventListener('click', function (event) {
    var button = event.target.closest('[data-project]');
    if (!button) return;
    var id = Number(button.getAttribute('data-project'));
    var project = projects.find(function (item) { return Number(item.id) === id; });
    open(project, Number(button.getAttribute('data-item')), button);
  });

  async function init() {
    await Site.ready;
    try {
      var results = await Promise.all([Site.api('/api/projects'), Site.api('/api/categories')]);
      projects = results[0].projects || [];
      walk(results[1].categories || [], null);
    } catch (err) {
      document.getElementById('projects-list').innerHTML =
        '<p class="empty-state container">Could not load the projects. Please refresh the page.</p>';
      return;
    }
    render();
    renderFilter();
    Site.api('/api/case-studies')
      .then(function (data) { renderCases(data.caseStudies || []); })
      .catch(function () { /* the section stays hidden */ });

    // Links from the home page point at one project
    var target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView();
  }

  init();
})();
