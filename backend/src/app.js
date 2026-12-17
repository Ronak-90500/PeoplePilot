import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import routes from './routes/index.js';
import { env } from './config/env.js';
import { notFound, errorHandler } from './middleware/error.js';

// CLIENT_ORIGIN is a comma-separated list. An entry may use "*" as a wildcard,
// e.g. https://people-pilot-*.vercel.app to allow every Vercel preview deployment.
export function corsOrigin(list) {
  const rules = list.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean).map((entry) =>
    entry.includes('*')
      ? new RegExp(`^${entry.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]*')}$`, 'i')
      : entry.toLowerCase());
  return (origin, cb) => {
    if (!origin) return cb(null, true); // same-origin, curl, health checks
    const o = origin.toLowerCase();
    cb(null, rules.some((r) => (typeof r === 'string' ? r === o : r.test(o))));
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false); // API responses are per-user and dynamic; avoid 304s from cached ETags
  app.use(helmet());
  app.use(cors({ origin: corsOrigin(env.clientOrigin), credentials: false }));
  app.use(express.json({ limit: '100kb' }));
  if (env.nodeEnv === 'development') app.use(morgan('dev'));
  app.use('/api', routes);

  // In production, serve the built React app (frontend/dist) from the same origin.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (env.nodeEnv === 'production' && fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
