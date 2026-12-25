'use strict';

const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const store = require('../db/store');
const asyncHandler = require('../lib/asyncHandler');

const router = express.Router();

const DUMMY_BCRYPT_HASH =
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.LOGIN_RATE_LIMIT_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Please try again later.' }
});

router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res, next) => {
    const email =
      typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password =
      typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const admin = (await store.admins.getAll()).find(
      (candidate) => candidate.email === email
    );

    const hashToCheck = admin ? admin.password_hash : DUMMY_BCRYPT_HASH;
    const valid = await bcrypt.compare(password, hashToCheck);
    if (!admin || !valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    req.session.regenerate((regenError) => {
      if (regenError) return next(regenError);
      req.session.admin = { id: admin.id, email: admin.email };
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.json({ admin: req.session.admin });
      });
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res, next) => {
    if (!req.session) return res.json({ ok: true });
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('portfolio.sid');
      res.json({ ok: true });
    });
  })
);

router.get('/me', (req, res) => {
  if (req.session && req.session.admin) {
    return res.json({ admin: req.session.admin });
  }
  return res.status(401).json({ error: 'Not authenticated.' });
});

router.post(
  '/password',
  asyncHandler(async (req, res, next) => {
    const session = req.session && req.session.admin;
    if (!session) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }

    const current =
      typeof req.body.current_password === 'string' ? req.body.current_password : '';
    const nextPassword =
      typeof req.body.new_password === 'string' ? req.body.new_password : '';

    if (!current || !nextPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required.' });
    }
    if (nextPassword.length < 10) {
      return res
        .status(400)
        .json({ error: 'New password must be at least 10 characters.' });
    }

    const admin = await store.admins.getById(session.id);
    if (!admin) {
      return res.status(401).json({ error: 'Account not found. Sign in again.' });
    }

    const valid = await bcrypt.compare(current, admin.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const rounds = Number(process.env.BCRYPT_ROUNDS) || 10;
    const password_hash = await bcrypt.hash(nextPassword, rounds);
    await store.admins.update(admin.id, { password_hash });

    req.session.regenerate((regenError) => {
      if (regenError) return next(regenError);
      req.session.admin = { id: admin.id, email: admin.email };
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.json({ ok: true });
      });
    });
  })
);

module.exports = router;
