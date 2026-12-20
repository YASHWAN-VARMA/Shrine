'use strict';

const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

// Liveness: the process is up. Readiness: the database answers. Hosts want them apart,
// because a restart fixes one and not the other.
router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
});

router.get('/ready', async (req, res) => {
  const state = mongoose.connection.readyState;
  const connected = state === 1;
  let ping = false;
  if (connected && mongoose.connection.db) {
    try {
      await mongoose.connection.db.admin().ping();
      ping = true;
    } catch {
      ping = false;
    }
  }
  res.status(connected && ping ? 200 : 503).json({
    status: connected && ping ? 'ready' : 'not-ready',
    database: connected ? 'connected' : 'disconnected',
    ping,
  });
});

module.exports = router;
