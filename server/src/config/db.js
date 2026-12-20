'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

// An unknown field in a filter is an error, not a silent no-op.
mongoose.set('strictQuery', true);
// A plain object arriving where a primitive is expected is sanitised instead of being
// treated as a query operator, which is what blocks NoSQL operator injection.
mongoose.set('sanitizeFilter', true);

async function connect(uri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  mongoose.connection.on('error', (error) => logger.error({ err: error }, 'mongodb connection error'));
  mongoose.connection.on('disconnected', () => logger.warn('mongodb disconnected'));

  await mongoose.connect(uri || env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 10,
  });

  logger.info({ db: mongoose.connection.name }, 'mongodb connected');
  return mongoose.connection;
}

async function disconnect() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
}

module.exports = { connect, disconnect, mongoose };
