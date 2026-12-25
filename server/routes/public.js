'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const store = require('../db/store');
const asyncHandler = require('../lib/asyncHandler');
const httpError = require('../lib/errors');
const { loaders } = require('../lib/public-data');

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent. Please try again later.' }
});

Object.entries(loaders).forEach(([name, load]) => {
  router.get(
    `/${name}`,
    asyncHandler(async (req, res) => {
      res.json(await load());
    })
  );
});

router.post(
  '/contact',
  contactLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const projectType = String(body.project_type || '').trim();
    const budget = String(body.budget || '').trim();
    const message = String(body.message || '').trim();

    if (!name || name.length > 120) {
      throw httpError(400, 'Please enter your name (up to 120 characters).');
    }
    if (!email || email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw httpError(400, 'Please enter a valid email address.');
    }
    if (!projectType || projectType.length > 100) {
      throw httpError(400, 'Please select a project type.');
    }
    if (budget.length > 100) {
      throw httpError(400, 'Budget must be 100 characters or fewer.');
    }
    if (!message || message.length > 5000) {
      throw httpError(400, 'Please enter a message (up to 5000 characters).');
    }

    await store.contact_messages.insert({
      name,
      email,
      project_type: projectType,
      budget,
      message,
      is_read: false,
      status: 'new'
    });

    res.status(201).json({
      ok: true,
      email_configured: false,
      message:
        'Thanks for reaching out. Your message has been saved. Email delivery is not configured, so no email was sent.'
    });
  })
);

module.exports = router;
