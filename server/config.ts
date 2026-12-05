export interface AmiConfig {
  host: string;
  port: number;
  username: string;
  secret: string;
}

export interface Config {
  port: number;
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
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: int(env.PORT, 3000),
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
  };
}
