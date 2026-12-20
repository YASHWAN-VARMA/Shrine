'use strict';

// A barrel so callers can require models in one line and so a missing model file is
// caught at boot rather than at first use.
const User = require('./User');
const Session = require('./Session');

module.exports = { User, Session };
