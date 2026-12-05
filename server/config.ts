import path from 'node:path';
import type { Config } from './types.js';

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const redisUrl = env.REDIS_URL || null;
  const databaseUrl = env.DATABASE_URL || null;
  if (redisUrl && !databaseUrl) throw new Error('REDIS_URL needs DATABASE_URL: separate workers need a shared database');
  return {
    port: int(env.PORT, 3000),
    databaseUrl,
    redisUrl,
    embeddedWorker: env.RUN_WORKER ? env.RUN_WORKER === 'true' : !redisUrl,
    workerConcurrency: int(env.WORKER_CONCURRENCY, 4),
    ingestToken: env.INGEST_TOKEN || 'dev-ingest-token',
    ami: env.AMI_HOST
      ? {
          host: env.AMI_HOST,
          port: int(env.AMI_PORT, 5038),
          username: env.AMI_USERNAME || 'insights',
          secret: env.AMI_SECRET || 'dev-ami-secret',
        }
      : null,
    defaultProvider: env.LLM_PROVIDER || 'mock',
    summaryIntervalMs: int(env.SUMMARY_INTERVAL_MIN, 2) * 60_000,
    gemini: { apiKey: env.GEMINI_API_KEY ?? '', model: env.GEMINI_MODEL || 'gemini-3.5-flash' },
    openai: {
      baseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      apiKey: env.OPENAI_API_KEY ?? '',
      model: env.OPENAI_MODEL ?? '',
    },
    webDir: path.resolve(env.WEB_DIR || 'web/dist'),
  };
}
