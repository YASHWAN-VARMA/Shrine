'use strict';

const express = require('express');
const authRoutes = require('./auth.routes');
const healthRoutes = require('./health.routes');

const router = express.Router();

// Ops endpoints sit outside the versioned API: they describe the process, not the data.
router.use('/', healthRoutes);

router.use('/api/v1/auth', authRoutes);

module.exports = router;
