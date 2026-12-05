export interface Config {
  port: number;
  /** Shared secret for /ingest. FreeSWITCH sends it as Basic auth, the AI agent service as Bearer. */
  ingestToken: string;
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: int(env.PORT, 3000),
    ingestToken: env.INGEST_TOKEN || 'dev-ingest-token',
  };
}
