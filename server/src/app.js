'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');

const env = require('./config/env');
const logger = require('./config/logger');
const requestId = require('./middleware/requestId');
const { globalLimiter } = require('./middleware/rateLimit');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const routes = require('./routes');

function createApp() {
  const app = express();

  // Behind a host or reverse proxy, so rate limits and logs see the real address.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  // A browser may call this API from the configured client origin, or from this same
  // host when the built client is served here. Matching the request's own host keeps a
  // deployment working when CLIENT_ORIGIN is stale or unset, and it never widens access
  // beyond the origin the browser is already on.
  const corsFor = (req) => {
    const host = req.get('host');
    const sameHost = (origin) =>
      Boolean(host) && (origin === 'https://' + host || origin === 'http://' + host);
    return {
      origin: (origin, callback) =>
        callback(null, !origin || origin === env.CLIENT_ORIGIN || sameHost(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    };
  };
  app.use((req, res, next) => cors(corsFor(req))(req, res, next));

  // 1 MB is enough for any record this app writes; exports are responses, not requests.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));

  app.use(globalLimiter);
  app.use(routes);

  // When a built client is present this process serves it too, so the app and its API sit
  // on one origin: no CORS preflights, and the refresh cookie is first-party rather than
  // a third-party cookie a browser may refuse. The build's presence is the signal, not
  // NODE_ENV: a host that built the client should serve it, and a development checkout
  // without a build keeps the API-only behaviour.
  const clientDir = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir, { index: false, maxAge: '1h' }));
    // Client-side routes get the app shell; API paths that reached this point are real
    // 404s and stay JSON.
    app.get(/^\/(?!api\/|public\/|health$).*/, (req, res) => {
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
