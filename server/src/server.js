'use strict';

const env = require('./config/env');
const logger = require('./config/logger');
const { connect, disconnect } = require('./config/db');
const { createApp } = require('./app');

async function main() {
  await connect();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'shrine api listening');
  });

  // Close the listener first so in-flight requests finish, then the database.
  const shutdown = async (signal) => {
    logger.info({ signal }, 'shutting down');
    server.close(async () => {
      await disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  logger.error({ err: error }, 'failed to start');
  process.exit(1);
});
