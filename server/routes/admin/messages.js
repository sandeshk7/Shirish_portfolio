'use strict';

const express = require('express');
const asyncHandler = require('../../lib/asyncHandler');
const httpError = require('../../lib/errors');
const store = require('../../db/store');
const { toBoolean } = require('../../lib/parse');

const router = express.Router();
const messages = store.contact_messages;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const all = await messages.getAll();
    all.sort((a, b) => Number(b.id) - Number(a.id));
    res.json({ messages: all });
  })
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await messages.getById(id);
    if (!existing) throw httpError(404, 'Message not found.');

    const isRead = toBoolean(req.body.is_read, !existing.is_read);
    const updated = await messages.update(id, {
      is_read: isRead,
      status: isRead ? 'read' : 'new'
    });
    res.json({ message: updated });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await messages.getById(id);
    if (!existing) throw httpError(404, 'Message not found.');

    const removed = await messages.remove(id);
    res.json({ message: removed });
  })
);

module.exports = router;
