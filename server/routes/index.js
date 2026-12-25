'use strict';

const express = require('express');
const { requireAdmin } = require('../middleware/requireAdmin');

const authRoutes = require('./auth');
const adminRoutes = require('./admin');
const publicRoutes = require('./public');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

router.use('/auth', authRoutes);
router.use('/admin', requireAdmin, adminRoutes);
router.use('/', publicRoutes);

module.exports = router;
