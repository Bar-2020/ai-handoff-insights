import express, { type ErrorRequestHandler, type Express } from 'express';
import { ingestRoutes } from './ingest/routes.js';
import type { AppDeps } from './types.js';

export function createApp({ config, ingest }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/ingest', ingestRoutes(ingest, config.ingestToken));

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'internal error' });
  };
  app.use(onError);

  return app;
}
