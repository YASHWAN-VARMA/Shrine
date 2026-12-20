'use strict';

process.env.NODE_ENV = 'test';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { applyMongooseSettings } = require('../src/config/mongooseSettings');

// The same globals the server boots with, so a setting that breaks a query in production
// fails here first.
applyMongooseSettings();

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'shrine_test' });

  // Unique and TTL indexes are what several tests rely on, so build them explicitly
  // instead of waiting for a background build that may not finish first.
  const models = require('../src/models');
  await Promise.all(Object.values(models).map((model) => model.syncIndexes()));
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  const names = Object.keys(collections);
  await Promise.all(names.map((name) => collections[name].deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});
