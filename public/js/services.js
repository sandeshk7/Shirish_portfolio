(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;

  var services = [];
  var activeGroup = 'all';
  var searchQuery = '';

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'group';
  }

  function groupList(items) {
    var order = [];
    var byKey = new Map();
    items.forEach(function (service) {
      var name = service.group || 'Other Services';
      var key = slugify(name);
      if (!byKey.has(key)) {
        var entry = { key: key, name: name, items: [] };
        byKey.set(key, entry);
        order.push(entry);
      }
      byKey.get(key).items.push(service);
    });
    return order;
  }

  function readRoute() {
    var params = new URLSearchParams(window.location.search);
    var group = params.get('group');
    activeGroup = group || 'all';
  }

  function updateRoute(groupKey) {
    var url = new URL(window.location.href);
    if (!groupKey || groupKey === 'all') url.searchParams.delete('group');
    else url.searchParams.set('group', groupKey);
    history.replaceState(null, '', url.pathname + url.search);
  }

  function renderTabs(groups) {
    var host = document.getElementById('service-tabs');
    var html = '<button class="service-tab' + (activeGroup === 'all' ? ' is-active' : '') +
      '" type="button" role="tab" aria-selected="' + (activeGroup === 'all') + '" data-group="all">All (' + services.length + ')</button>';
    html += groups.map(function (group) {
      var isActive = activeGroup === group.key;
      return '<button class="service-tab' + (isActive ? ' is-active' : '') +
        '" type="button" role="tab" aria-selected="' + isActive + '" data-group="' + esc(group.key) + '">' +
        esc(group.name) + ' (' + group.items.length + ')</button>';
    }).join('');
    host.innerHTML = html;
  }

  function renderCatalogue() {
    var host = document.getElementById('catalogue-groups');
    var q = searchQuery.trim().toLowerCase();
    var groups = groupList(services);
    renderTabs(groups);

    var filteredGroups = groups
      .filter(function (group) {
        return activeGroup === 'all' || group.key === activeGroup;
      })
      .map(function (group) {
        var items = group.items.filter(function (service) {
          if (!q) return true;
          return (service.title || '').toLowerCase().indexOf(q) !== -1 ||
            (service.description || '').toLowerCase().indexOf(q) !== -1 ||
            (service.group || '').toLowerCase().indexOf(q) !== -1;
        });
        return { key: group.key, name: group.name, items: items };
      })
      .filter(function (group) {
        return group.items.length > 0;
      });

    if (!filteredGroups.length) {
      host.innerHTML = '<div class="empty-state"><p>No published services match this filter.</p></div>';
      return;
    }

    host.innerHTML = filteredGroups.map(function (group) {
      return '<section class="service-group" aria-labelledby="group-' + esc(group.key) + '">' +
        '<h2 class="service-group-title" id="group-' + esc(group.key) + '">' + esc(group.name) + '</h2>' +
        '<div class="service-grid">' +
          group.items.map(function (service) {
            var initials = String(service.title || '').split(' ').map(function (word) {
              return word.charAt(0);
            }).join('').slice(0, 3).toUpperCase();
            var thumb = service.thumbnail
              ? '<img ' + Site.imgAttrs(service.thumbnail, '(max-width: 700px) 100vw, 25vw', [480, 800]) + ' alt="' + esc(service.title) + '" loading="lazy" decoding="async">'
              : '<span class="mono" aria-hidden="true">' + esc(initials) + '</span>';
            var desc = service.description || ('Scoped visual deliverables within ' + group.name + '.');
            return '<a class="service-card" href="/service-detail.html?slug=' + encodeURIComponent(service.slug) + '">' +
              '<div class="thumb">' + thumb + '</div>' +
              '<div class="body">' +
                '<h3>' + esc(service.title) + '</h3>' +
                '<p>' + esc(desc) + '</p>' +
                '<span class="more">View Service Details →</span>' +
              '</div>' +
            '</a>';
          }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  async function init() {
    await Site.ready;
    readRoute();

    try {
      var data = await Site.api('/api/services');
      services = (data.services || []).filter(function (service) {
        return service.is_published !== false && service.is_published !== 'false';
      });
    } catch (err) {
      document.getElementById('catalogue-groups').innerHTML =
        '<p class="empty-state">Could not load services.</p>';
      return;
    }

    if (!services.length) {
      document.getElementById('catalogue-groups').innerHTML =
        '<p class="empty-state">Services will appear here once published in the admin.</p>';
      return;
    }

    var groups = groupList(services);
    if (activeGroup !== 'all' && !groups.some(function (g) { return g.key === activeGroup; })) {
      activeGroup = 'all';
    }

    renderCatalogue();

    document.getElementById('service-tabs').addEventListener('click', function (event) {
      var tab = event.target.closest('[data-group]');
      if (!tab) return;
      activeGroup = tab.getAttribute('data-group');
      updateRoute(activeGroup);
      renderCatalogue();
    });

    document.getElementById('service-search').addEventListener('input', function (event) {
      searchQuery = event.target.value;
      renderCatalogue();
    });
  }

  init();
})();
