(function () {
  'use strict';

  var ICONS = {
    overview: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    projects: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/>',
    categories: '<path d="M4 6h16M4 12h10M4 18h6"/>',
    clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
    services: '<path d="M12 2l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 15.6 6.6 18.5l1.2-6L3.3 8.3l6.1-.7z"/>',
    media: '<rect x="2" y="5" width="15" height="14" rx="2"/><path d="M17 10l5-3v10l-5-3"/>',
    cases: '<path d="M4 4h12l4 4v12H4z"/><path d="M8 12h8M8 16h5"/>',
    content: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    messages: '<path d="M3 5h18v12H8l-5 4z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'
  };

  var NAV = [
    { group: 'Studio' },
    ['dashboard.html', 'Overview', 'overview'],
    ['messages.html', 'Messages', 'messages'],
    { group: 'Portfolio' },
    ['projects.html', 'Projects', 'projects'],
    ['media.html', 'Media Library', 'media'],
    ['categories.html', 'Categories', 'categories'],
    ['clients.html', 'Clients', 'clients'],
    ['case-studies.html', 'Case Studies', 'cases'],
    { group: 'Website' },
    ['services.html', 'Services', 'services'],
    ['content.html', 'Website Content', 'content'],
    ['settings.html', 'Settings', 'settings']
  ];

  var state = { admin: null };

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }
  function $all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function toast(message, kind) {
    var stack = $('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(function () {
      el.remove();
    }, 4200);
  }

  async function api(path, options) {
    var opts = Object.assign({ credentials: 'same-origin', headers: {} }, options || {});
    if (opts.body !== undefined && !(opts.body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      if (typeof opts.body !== 'string') opts.body = JSON.stringify(opts.body);
    }
    var res = await fetch(path, opts);
    var text = await res.text();
    var data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (err) {
      data = { raw: text };
    }
    if (res.status === 401) {
      window.location.href = '/admin/login.html';
      throw new Error('Session expired. Please sign in again.');
    }
    if (!res.ok) {
      throw new Error((data && data.error) || 'Request failed (' + res.status + ')');
    }
    return data;
  }

  function apiUpload(path, formData, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', path);
      xhr.withCredentials = true;
      xhr.upload.onprogress = function (event) {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = function () {
        var data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (err) {
          data = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) return resolve(data);
        if (xhr.status === 401) {
          window.location.href = '/admin/login.html';
          return reject(new Error('Session expired.'));
        }
        reject(new Error((data && data.error) || 'Upload failed (' + xhr.status + ')'));
      };
      xhr.onerror = function () {
        reject(new Error('Network error during upload.'));
      };
      xhr.send(formData);
    });
  }

  function openModal(title, bodyHtml) {
    closeModal();
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.id = 'modal';
    wrap.innerHTML =
      '<div class="modal-card">' +
      '<div class="modal-head"><h2>' + escapeHtml(title) + '</h2>' +
      '<button type="button" class="icon-btn" data-close>&times;</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (event) {
      if (event.target === wrap || event.target.hasAttribute('data-close')) closeModal();
    });
    return wrap;
  }
  function closeModal() {
    var modal = document.getElementById('modal');
    if (modal) modal.remove();
  }

  function renderSidebar() {
    var container = document.getElementById('sidebar');
    if (!container) return;
    var active = document.body.getAttribute('data-page') || '';
    var links = NAV.map(function (item) {
      if (item.group) return '<div class="side-group">' + item.group + '</div>';
      var isActive = item[0] === active;
      return (
        '<a class="side-link' + (isActive ? ' active' : '') + '" href="/admin/' + item[0] + '"' +
        (isActive ? ' aria-current="page"' : '') + '>' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[item[2]] || '') + '</svg>' +
        item[1] + '</a>'
      );
    }).join('');
    container.innerHTML =
      '<div class="brand"><span class="brand-mark" aria-hidden="true">S</span>' +
      '<div>SHIRISH<span>STUDIO CMS</span></div></div>' +
      '<nav class="side-nav" aria-label="Admin">' + links + '</nav>' +
      '<div class="side-foot"><span data-admin-email></span>' +
      '<div class="side-foot-row"><a href="/" target="_blank" rel="noopener">View site ↗</a>' +
      '<button class="link-btn" id="logout-btn" type="button">Log out</button></div></div>';
  }

  async function init() {
    if (window.location.pathname.endsWith('/login.html')) return;

    var me = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (!me.ok) {
      var target = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = '/admin/login.html?next=' + target;
      return new Promise(function () {});
    }

    var payload = await me.json();
    state.admin = payload.admin;
    renderSidebar();
    $all('[data-admin-email]').forEach(function (el) {
      el.textContent = payload.admin.email;
    });

    var logout = document.getElementById('logout-btn');
    if (logout) {
      logout.addEventListener('click', async function () {
        try {
          await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
        } catch (err) {
          /* ignore */
        }
        window.location.href = '/admin/login.html';
      });
    }

    var toggle = document.getElementById('menu-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        document.body.classList.toggle('nav-open');
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (document.getElementById('modal')) closeModal();
      else document.body.classList.remove('nav-open');
    });

    var title = document.getElementById('page-title');
    var bodyTitle = document.body.getAttribute('data-title');
    if (title && bodyTitle) title.textContent = bodyTitle;
  }

  window.AdminApp = {
    api: api,
    apiUpload: apiUpload,
    escapeHtml: escapeHtml,
    $: $,
    $all: $all,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    state: state,
    ready: null
  };
  window.AdminApp.ready = init();
})();
