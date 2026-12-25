(function () {
  'use strict';

  var Site = window.Site;
  var esc = Site.escapeHtml;

  var tree = [];
  var projects = [];
  var clients = [];
  var byPath = new Map();
  var bySlug = new Map();
  var firstEntry = null;
  var current = null;
  var groups = [];
  var lightbox = { items: [], index: 0 };
  var lastFocus = null;

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/['"]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  }

  function indexTree(nodes, parentPath, parentNodes) {
    nodes.forEach(function (node) {
      var path = parentPath.concat(node.slug);
      var nodesPath = parentNodes.concat(node);
      var entry = {
        node: node,
        path: path,
        pathKey: path.join('/'),
        nodes: nodesPath,
        parent: parentNodes.length ? parentNodes[parentNodes.length - 1] : null
      };
      byPath.set(entry.pathKey, entry);
      if (!bySlug.has(node.slug)) bySlug.set(node.slug, entry);
      if (!firstEntry) firstEntry = entry;
      indexTree(node.children || [], path, nodesPath);
    });
  }

  function collectIds(node, set) {
    set = set || new Set();
    set.add(Number(node.id));
    (node.children || []).forEach(function (child) { collectIds(child, set); });
    return set;
  }

  function campaignLabel(project) {
    return String(project.campaign_name || project.title || '').trim();
  }

  function projectsIn(entry, client, campaignSlug) {
    var ids = collectIds(entry.node);
    return projects.filter(function (project) {
      if (project.status && project.status !== 'published') return false;
      if (!ids.has(Number(project.category_id))) return false;
      if (client && Number(project.client_id) !== Number(client.id)) return false;
      if (campaignSlug && slugify(campaignLabel(project)) !== campaignSlug) return false;
      return true;
    });
  }

  function clientBySlug(slug) {
    return clients.find(function (client) { return client.slug === slug; }) || null;
  }

  function clientsFor(entry) {
    var ids = collectIds(entry.node);
    var catProjects = projects.filter(function (project) {
      return (!project.status || project.status === 'published') && ids.has(Number(project.category_id));
    });
    return clients.filter(function (client) {
      if (client.category_id != null && ids.has(Number(client.category_id))) return true;
      return catProjects.some(function (project) {
        return Number(project.client_id) === Number(client.id);
      });
    });
  }

  function isGroupedCategory(entry) {
    if (entry.path.indexOf('brand-campaign-designs') !== -1) return true;
    return entry.nodes.some(function (node) {
      var s = String(node.slug || '').toLowerCase();
      var n = String(node.name || '').toLowerCase();
      return s === 'gdn' || s.indexOf('gdn') !== -1 || n.indexOf('google display') !== -1;
    });
  }

  function campaignsFor(entry, client) {
    var list = projectsIn(entry, client, null);
    var map = new Map();
    list.forEach(function (project) {
      var label = campaignLabel(project);
      if (!label) return;
      var slug = slugify(label);
      if (!map.has(slug)) {
        map.set(slug, { slug: slug, label: label, count: 0 });
      }
      map.get(slug).count += 1;
    });
    return Array.from(map.values());
  }

  function shouldShowCampaignFilters(entry, entryClients, campaigns) {
    if (!campaigns.length) return false;
    if (isGroupedCategory(entry)) return true;
    if (entry.path[0] === 'personal-projects' && !(entry.node.children || []).length && !entryClients.length) {
      return true;
    }
    return false;
  }

  function parseRoute() {
    var raw = location.hash.replace(/^#\/?/, '');
    var query = '';
    var qIndex = raw.indexOf('?');
    if (qIndex >= 0) {
      query = raw.slice(qIndex + 1);
      raw = raw.slice(0, qIndex);
    }
    var parts = raw.split('/').filter(Boolean).map(function (segment) {
      try { return decodeURIComponent(segment); } catch (e) { return segment; }
    });
    var pathKey = parts.join('/');
    var lastSlug = parts.length ? parts[parts.length - 1] : '';
    var entry = byPath.get(pathKey) || bySlug.get(lastSlug) || firstEntry;
    if (!entry) return null;

    var params = new URLSearchParams(query);
    var client = clientBySlug(params.get('client') || '');
    if (client) {
      var allowed = clientsFor(entry);
      if (!allowed.some(function (item) { return Number(item.id) === Number(client.id); })) {
        client = null;
      }
    }

    var campaignParam = params.get('campaign') || '';
    var campaign = null;
    if (campaignParam) {
      var normalized = slugify(campaignParam);
      var available = campaignsFor(entry, client);
      campaign = available.find(function (item) {
        return item.slug === campaignParam || item.slug === normalized;
      }) || null;
    }

    return { entry: entry, client: client, campaign: campaign };
  }

  function navigate(pathSlugs, clientSlug, campaignSlug) {
    var hash = '#/' + pathSlugs.map(encodeURIComponent).join('/');
    var params = new URLSearchParams();
    if (clientSlug) params.set('client', clientSlug);
    if (campaignSlug) params.set('campaign', campaignSlug);
    var qs = params.toString();
    if (qs) hash += '?' + qs;
    if (location.hash === hash) renderRoute();
    else location.hash = hash;
  }

  function renderTop() {
    var host = document.getElementById('work-cats');
    var activeRoot = current.entry.path[0];
    host.innerHTML = tree.map(function (node) {
      var isActive = node.slug === activeRoot;
      return '<button class="work-cat' + (isActive ? ' is-active' : '') +
        '" type="button" data-root="' + esc(node.slug) + '"' +
        (isActive ? ' aria-current="true"' : '') + '>' + esc(node.name) + '</button>';
    }).join('');
  }

  function renderBreadcrumbs() {
    var host = document.getElementById('breadcrumbs');
    var parts = current.entry.nodes.map(function (node, index) {
      var isLast = index === current.entry.nodes.length - 1 && !current.client && !current.campaign;
      if (isLast) return '<span class="current" aria-current="page">' + esc(node.name) + '</span>';
      return '<button type="button" data-crumb="' + index + '">' + esc(node.name) + '</button>';
    });
    var html = parts.join('<span class="sep" aria-hidden="true">/</span>');
    if (current.client) {
      if (!current.campaign) {
        html += '<span class="sep" aria-hidden="true">/</span><span class="current" aria-current="page">' + esc(current.client.name) + '</span>';
      } else {
        html += '<span class="sep" aria-hidden="true">/</span><button type="button" data-crumb-client="1">' + esc(current.client.name) + '</button>';
      }
    }
    if (current.campaign) {
      html += '<span class="sep" aria-hidden="true">/</span><span class="current" aria-current="page">' + esc(current.campaign.label) + '</span>';
    }
    host.innerHTML = html;
  }

  function subnavButton(entry, label, options) {
    var opts = options || {};
    var classes = [];
    if (opts.active) classes.push('is-active');
    if (opts.ancestor) classes.push('is-ancestor');
    return '<button type="button" data-sub-path="' + esc(entry.pathKey) + '"' +
      (opts.clientSlug ? ' data-sub-client="' + esc(opts.clientSlug) + '"' : '') +
      (opts.campaignSlug ? ' data-sub-campaign="' + esc(opts.campaignSlug) + '"' : '') +
      (opts.depth != null ? ' data-depth="' + opts.depth + '"' : '') +
      (classes.length ? ' class="' + classes.join(' ') + '"' : '') +
      (opts.active ? ' aria-current="true"' : '') + '>' +
      '<span>' + esc(label) + '</span><span class="count">' + (opts.count || '') + '</span></button>';
  }

  function renderCategoryTreeButtons(nodes, parentPath, depth, activeIds, currentId) {
    var html = '';
    nodes.forEach(function (node) {
      var path = parentPath.concat(node.slug);
      var nodeEntry = byPath.get(path.join('/'));
      if (!nodeEntry) return;
      var isCurrent = Number(node.id) === currentId && !current.client && !current.campaign;
      var isAncestor = Number(node.id) !== currentId && activeIds.has(Number(node.id));
      html += subnavButton(nodeEntry, node.name, {
        depth: depth,
        active: isCurrent,
        ancestor: isAncestor,
        count: projectsIn(nodeEntry, null, null).length
      });
      if (node.children && node.children.length) {
        html += renderCategoryTreeButtons(node.children, path, Math.min(depth + 1, 3), activeIds, currentId);
      }
    });
    return html;
  }

  function renderSubnav() {
    var host = document.getElementById('subnav');
    var entry = current.entry;
    var rootEntry = byPath.get(entry.path[0]) || entry;
    var rootChildren = rootEntry.node.children || [];
    var entryClients = clientsFor(entry);
    var campaigns = campaignsFor(entry, current.client);
    var showCampaigns = shouldShowCampaignFilters(entry, entryClients, campaigns);

    var sections = [];

    if (rootChildren.length) {
      var activeIds = new Set(entry.nodes.map(function (n) { return Number(n.id); }));
      var currentId = Number(entry.node.id);
      var catHtml = '<div class="subnav-section"><div class="subnav-title">Categories</div>';
      catHtml += subnavButton(rootEntry, 'All ' + rootEntry.node.name, {
        depth: 0,
        active: Number(rootEntry.node.id) === currentId && !current.client && !current.campaign,
        ancestor: Number(rootEntry.node.id) !== currentId,
        count: projectsIn(rootEntry, null, null).length
      });
      catHtml += renderCategoryTreeButtons(rootChildren, rootEntry.path, 1, activeIds, currentId);
      catHtml += '</div>';
      sections.push(catHtml);
    }

    if (entryClients.length) {
      var clientHtml = '<div class="subnav-section"><div class="subnav-title">Clients</div>';
      clientHtml += subnavButton(entry, 'All ' + entry.node.name, {
        active: !current.client && !current.campaign,
        count: projectsIn(entry, null, null).length
      });
      clientHtml += entryClients.map(function (client) {
        return subnavButton(entry, client.name, {
          clientSlug: client.slug,
          active: current.client && current.client.slug === client.slug && !current.campaign,
          count: projectsIn(entry, client, null).length
        });
      }).join('');
      clientHtml += '</div>';
      sections.push(clientHtml);
    }

    if (showCampaigns) {
      var campTitle = entry.path[0] === 'personal-projects' ? 'Projects' : 'Campaigns';
      var campHtml = '<div class="subnav-section"><div class="subnav-title">' + campTitle + '</div>';
      campHtml += subnavButton(entry, 'All ' + campTitle.toLowerCase(), {
        clientSlug: current.client ? current.client.slug : null,
        active: !current.campaign,
        count: projectsIn(entry, current.client, null).length
      });
      campHtml += campaigns.map(function (camp) {
        return subnavButton(entry, camp.label, {
          clientSlug: current.client ? current.client.slug : null,
          campaignSlug: camp.slug,
          active: current.campaign && current.campaign.slug === camp.slug,
          count: camp.count
        });
      }).join('');
      campHtml += '</div>';
      sections.push(campHtml);
    }

    if (!sections.length) {
      sections.push(
        '<div class="subnav-section"><div class="subnav-title">Browse</div>' +
        subnavButton(entry, 'All ' + entry.node.name, {
          active: true,
          count: projectsIn(entry, null, null).length
        }) +
        '</div>'
      );
    }

    host.innerHTML = sections.join('');
  }

  function mediaTile(entry, groupIndex, itemIndex) {
    var media = entry.media;
    var inner = media.type === 'video'
      ? '<video src="' + esc(media.file_path) + '" preload="metadata" muted playsinline></video>' +
        '<span class="play">Play video</span>'
      : '<img src="' + esc(media.thumb_path || media.file_path) + '" alt="' +
        esc(media.alt_text || entry.project.title) + '" loading="lazy">';
    var title = entry.project.title || 'Untitled';
    var campaign = entry.project.campaign_name ? String(entry.project.campaign_name).trim() : '';
    var showMeta = campaign && campaign.toLowerCase() !== title.trim().toLowerCase() ? campaign : '';
    var rightMeta = media.type === 'video' ? (showMeta ? showMeta + ' · Video' : 'Video') : showMeta;

    return '<button class="masonry-item" type="button" data-group="' + groupIndex +
      '" data-item="' + itemIndex + '" aria-label="Open ' + esc(title) + '">' +
      inner +
      '<span class="caption">' +
        '<span class="caption-title">' + esc(title) + '</span>' +
        (rightMeta ? '<span class="caption-meta">' + esc(rightMeta) + '</span>' : '') +
      '</span>' +
    '</button>';
  }

  function renderGallery() {
    var host = document.getElementById('work-gallery');
    var campaignSlug = current.campaign ? current.campaign.slug : null;
    var filtered = projectsIn(current.entry, current.client, campaignSlug).filter(function (project) {
      return (project.media || []).length > 0;
    });

    var totalMedia = filtered.reduce(function (sum, project) {
      return sum + project.media.length;
    }, 0);

    var titleParts = [current.entry.node.name];
    if (current.client) titleParts.push(current.client.name);
    if (current.campaign) titleParts.push(current.campaign.label);
    document.getElementById('work-title').textContent = titleParts.join(' — ');

    var desc = current.entry.node.description ||
      'Design work filed under ' + current.entry.node.name + '. Select a filter to narrow the gallery.';
    if (current.campaign) {
      desc = 'Viewing campaign collection: ' + current.campaign.label + '.';
    } else if (current.client) {
      desc = 'Designs associated with ' + current.client.name + '.';
    }
    document.getElementById('work-desc').textContent = desc;

    document.getElementById('work-count').textContent =
      filtered.length + (filtered.length === 1 ? ' project' : ' projects') + ' · ' +
      totalMedia + (totalMedia === 1 ? ' piece' : ' pieces');

    var back = document.getElementById('back-button');
    if (current.campaign) {
      back.hidden = false;
      back.textContent = 'Back to ' + (current.client ? current.client.name : current.entry.node.name);
    } else if (current.client) {
      back.hidden = false;
      back.textContent = 'Back to ' + current.entry.node.name;
    } else if (current.entry.parent) {
      back.hidden = false;
      back.textContent = 'Back to ' + current.entry.parent.name;
    } else {
      back.hidden = true;
    }

    groups = [];

    if (!filtered.length) {
      host.innerHTML = '<div class="empty-state"><p>No published designs in this selection yet.</p>' +
        '<p class="muted">New work will appear here once it is published in the admin.</p></div>';
      return;
    }

    var grouping = isGroupedCategory(current.entry);

    if (grouping) {
      var groupMap = new Map();
      filtered.forEach(function (project) {
        var name = campaignLabel(project) || 'Campaign';
        var slug = slugify(name);
        if (!groupMap.has(slug)) {
          groupMap.set(slug, {
            slug: slug,
            name: name,
            description: project.description || '',
            year: project.year || null,
            items: []
          });
        }
        var bucket = groupMap.get(slug);
        if (!bucket.description && project.description) bucket.description = project.description;
        project.media.forEach(function (media) {
          bucket.items.push({ project: project, media: media });
        });
      });

      var blocks = [];
      groupMap.forEach(function (bucket) {
        var groupIndex = groups.length;
        groups.push(bucket.items);
        var metaBits = [bucket.items.length + ' ' + (bucket.items.length === 1 ? 'piece' : 'pieces')];
        if (bucket.year) metaBits.push(String(bucket.year));
        blocks.push(
          '<section class="campaign-group">' +
            '<div class="campaign-group-head">' +
              '<h3>' + esc(bucket.name) + '<span>' + esc(metaBits.join(' · ')) + '</span></h3>' +
              (!current.campaign
                ? '<button class="campaign-group-link" type="button" data-focus-campaign="' + esc(bucket.slug) + '">Open campaign →</button>'
                : '') +
            '</div>' +
            (bucket.description ? '<p class="campaign-group-desc">' + esc(bucket.description) + '</p>' : '') +
            '<div class="masonry">' +
              bucket.items.map(function (entry, itemIndex) {
                return mediaTile(entry, groupIndex, itemIndex);
              }).join('') +
            '</div>' +
          '</section>'
        );
      });
      host.innerHTML = blocks.join('');
    } else {
      var items = [];
      filtered.forEach(function (project) {
        project.media.forEach(function (media) {
          items.push({ project: project, media: media });
        });
      });
      groups.push(items);
      host.innerHTML = '<div class="masonry">' + items.map(function (entry, index) {
        return mediaTile(entry, 0, index);
      }).join('') + '</div>';
    }
  }

  function renderRoute() {
    var route = parseRoute();
    if (!route) return;
    current = route;
    renderTop();
    renderBreadcrumbs();
    renderSubnav();
    renderGallery();
  }

  function openLightbox(groupIndex, itemIndex) {
    var items = groups[groupIndex] || [];
    if (!items.length) return;
    lastFocus = document.activeElement;
    lightbox.items = items;
    lightbox.index = Math.max(0, Math.min(itemIndex, items.length - 1));
    showLightbox();
    var closeButton = document.querySelector('#lightbox [data-lb="close"]');
    if (closeButton) closeButton.focus();
  }

  function showLightbox() {
    var entry = lightbox.items[lightbox.index];
    var media = entry.media;
    var stage = document.getElementById('lightbox-stage');
    var caption = document.getElementById('lightbox-caption');
    var box = document.getElementById('lightbox');

    if (media.type === 'video') {
      stage.innerHTML = '<video src="' + esc(media.file_path) + '" controls playsinline preload="metadata"></video>';
    } else {
      stage.innerHTML = '<img src="' + esc(Site.sizedSrc(media.file_path, 2000)) + '" alt="' + esc(media.alt_text || entry.project.title || '') + '">';
    }

    var parts = [];
    if (lightbox.items.length > 1) {
      parts.push((lightbox.index + 1) + ' / ' + lightbox.items.length);
    }
    if (media.caption) parts.push(media.caption);
    else if (media.alt_text) parts.push(media.alt_text);
    if (entry.project.campaign_name) parts.push(entry.project.campaign_name);
    if (entry.project.title && entry.project.title !== entry.project.campaign_name) {
      parts.push(entry.project.title);
    }
    caption.textContent = parts.join(' — ');

    var multiple = lightbox.items.length > 1;
    box.querySelector('[data-lb="prev"]').hidden = !multiple;
    box.querySelector('[data-lb="next"]').hidden = !multiple;

    box.classList.add('is-open');
    box.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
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

  function stepLightbox(direction) {
    if (!lightbox.items.length) return;
    var next = lightbox.index + direction;
    if (next < 0) next = lightbox.items.length - 1;
    if (next >= lightbox.items.length) next = 0;
    lightbox.index = next;
    showLightbox();
  }

  function trapLightboxFocus(event) {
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

  function attachEvents() {
    document.getElementById('work-cats').addEventListener('click', function (event) {
      var button = event.target.closest('[data-root]');
      if (!button) return;
      var entry = byPath.get(button.getAttribute('data-root')) || bySlug.get(button.getAttribute('data-root'));
      if (entry) navigate(entry.path, null, null);
    });

    document.getElementById('breadcrumbs').addEventListener('click', function (event) {
      var clientBtn = event.target.closest('[data-crumb-client]');
      if (clientBtn && current.client) {
        navigate(current.entry.path, current.client.slug, null);
        return;
      }
      var button = event.target.closest('[data-crumb]');
      if (!button) return;
      var index = Number(button.getAttribute('data-crumb'));
      navigate(current.entry.path.slice(0, index + 1), null, null);
    });

    document.getElementById('subnav').addEventListener('click', function (event) {
      var button = event.target.closest('[data-sub-path]');
      if (!button) return;
      var entry = byPath.get(button.getAttribute('data-sub-path'));
      if (!entry) return;
      navigate(
        entry.path,
        button.getAttribute('data-sub-client') || null,
        button.getAttribute('data-sub-campaign') || null
      );
    });

    document.getElementById('back-button').addEventListener('click', function () {
      if (current.campaign) {
        navigate(current.entry.path, current.client ? current.client.slug : null, null);
      } else if (current.client) {
        navigate(current.entry.path, null, null);
      } else if (current.entry.parent) {
        navigate(current.entry.path.slice(0, -1), null, null);
      }
    });

    document.getElementById('work-gallery').addEventListener('click', function (event) {
      var campBtn = event.target.closest('[data-focus-campaign]');
      if (campBtn) {
        navigate(
          current.entry.path,
          current.client ? current.client.slug : null,
          campBtn.getAttribute('data-focus-campaign')
        );
        return;
      }
      var tile = event.target.closest('[data-group]');
      if (!tile) return;
      openLightbox(Number(tile.getAttribute('data-group')), Number(tile.getAttribute('data-item')));
    });

    var box = document.getElementById('lightbox');
    box.addEventListener('click', function (event) {
      if (event.target === box) closeLightbox();
      var action = event.target.closest('[data-lb]');
      if (!action) return;
      var kind = action.getAttribute('data-lb');
      if (kind === 'close') closeLightbox();
      else if (kind === 'full') toggleFullscreen();
      else if (kind === 'prev') stepLightbox(-1);
      else if (kind === 'next') stepLightbox(1);
    });

    document.addEventListener('keydown', function (event) {
      if (!box.classList.contains('is-open')) return;
      if (event.key === 'Escape') closeLightbox();
      else if (event.key === 'ArrowLeft') stepLightbox(-1);
      else if (event.key === 'ArrowRight') stepLightbox(1);
      else if (event.key === 'f' || event.key === 'F') toggleFullscreen();
      else if (event.key === 'Tab') trapLightboxFocus(event);
    });

    document.addEventListener('fullscreenchange', function () {
      var button = box.querySelector('[data-lb="full"]');
      if (button) {
        button.setAttribute('aria-label',
          document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen');
      }
    });

    window.addEventListener('hashchange', renderRoute);
  }

  async function init() {
    await Site.ready;
    var results;
    try {
      results = await Promise.all([
        Site.api('/api/categories'),
        Site.api('/api/projects'),
        Site.api('/api/clients')
      ]);
    } catch (err) {
      document.getElementById('work-gallery').innerHTML =
        '<p class="empty-state">Could not load portfolio data.</p>';
      return;
    }

    tree = results[0].categories || [];
    projects = (results[1].projects || []).filter(function (project) {
      return !project.status || project.status === 'published';
    });
    clients = results[2].clients || [];

    indexTree(tree, [], []);

    if (!firstEntry) {
      document.getElementById('work-gallery').innerHTML =
        '<p class="empty-state">No categories have been published yet.</p>';
      return;
    }

    if (!location.hash) {
      history.replaceState(null, '', '#/' + firstEntry.pathKey);
    }

    attachEvents();
    renderRoute();
  }

  init();
})();
