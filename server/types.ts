import type { ProviderRegistry } from './analysis/providers/registry.js';
import type { SummaryControl } from './api/types.js';
import type { Ingest } from './jobs/enqueue.js';
import type { JobQueue } from './jobs/types.js';
import type { Store } from './store/types.js';

/** Everything the HTTP app needs, passed in so tests can swap parts. */
export interface AppDeps {
  config: Config;
  store: Store;
  queue: JobQueue;
  ingest: Ingest;
  registry: ProviderRegistry;
  summaries: SummaryControl;
}

export interface AmiConfig {
  host: string;
  port: number;
  username: string;
  secret: string;
}

export interface Config {
  port: number;
  /** Postgres. Without it, data lives in memory (fine for `npm run dev` and tests). */
  databaseUrl: string | null;
  /** Redis for the BullMQ job queue. Without it, jobs run in an in-memory queue inside the app. */
  redisUrl: string | null;
  /** Run the analysis worker inside the app process. On by default when there is no Redis. */
  embeddedWorker: boolean;
  /** Calls one worker analyzes at the same time. */
  workerConcurrency: number;
  /** Shared secret for /ingest. FreeSWITCH sends it as Basic auth, the AI agent service as Bearer. */
  ingestToken: string;
  /** Asterisk manager connection. Null when AMI_HOST is not set. */
  ami: AmiConfig | null;
  /** Provider used until someone picks another on the dashboard. */
  defaultProvider: string;
  /** How often the fixes summary is rewritten. */
  summaryIntervalMs: number;
  gemini: { apiKey: string; model: string };
  openai: { baseUrl: string; apiKey: string; model: string };
  /** Built dashboard to serve. Skipped when the folder does not exist (e.g. while Vite serves it). */
  webDir: string;
}

export interface Runtime {
  store: Store;
  queue: JobQueue;
  registry: ProviderRegistry;
  close(): Promise<void>;
}
