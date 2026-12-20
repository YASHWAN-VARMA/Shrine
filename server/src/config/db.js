'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');
const { applyMongooseSettings } = require('./mongooseSettings');

applyMongooseSettings();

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
