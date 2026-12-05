import express, { type ErrorRequestHandler, type Express } from 'express';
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

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'internal error' });
  };
  app.use(onError);

  return app;
}
