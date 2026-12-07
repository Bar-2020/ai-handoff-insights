import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { analysisRoutes } from './api/analysis.routes.js';
import { callsRoutes } from './api/calls.routes.js';
import { insightsRoutes } from './api/insights.routes.js';
import { jobsRoutes } from './api/jobs.routes.js';
import { settingsRoutes } from './api/settings.routes.js';
import { ingestRoutes } from './ingest/routes.js';
import type { AppDeps } from './types.js';

export function createApp({ config, store, queue, ingest, registry, summaries }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/ingest', ingestRoutes(ingest, config.ingestToken));
  app.use('/api', insightsRoutes(store, queue, summaries));
  app.use('/api', callsRoutes(store, queue));
  app.use('/api', jobsRoutes(queue));
  app.use('/api', settingsRoutes(registry));
  app.use('/api', analysisRoutes(store, queue, registry));

  if (existsSync(config.frontendDir)) {
    app.use(express.static(config.frontendDir));
    // Single-page app: any other GET outside the API gets the dashboard.
    app.get('/{*path}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ingest/')) return next();
      res.sendFile(path.join(config.frontendDir, 'index.html'));
    });
  }

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'internal error' });
  };
  app.use(onError);

  return app;
}
