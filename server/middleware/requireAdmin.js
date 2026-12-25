'use strict';

function isAdmin(req) {
  return Boolean(req.session && req.session.admin);
}

function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  return res.status(401).json({ error: 'Authentication required.' });
}

function requireAdminPage(req, res, next) {
  if (isAdmin(req)) return next();
  const target = encodeURIComponent(req.originalUrl || '/admin/dashboard.html');
  return res.redirect(`/admin/login.html?next=${target}`);
}

module.exports = { requireAdmin, requireAdminPage, isAdmin };
