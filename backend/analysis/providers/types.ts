import type { AnalyzeInput, SummaryInput } from '../types.js';

export type ProviderId = 'mock' | 'gemini' | 'openai';

/**
 * An LLM (or rules) backend. Providers return raw JSON; the caller validates it,
 * so a provider never decides what is accepted.
 */
export interface InsightProvider {
  readonly id: ProviderId;
  readonly label: string;
  readonly model: string;
  /** False when a key or model is missing; the dashboard shows it disabled. */
  isConfigured(): boolean;
  analyzeCall(input: AnalyzeInput, signal?: AbortSignal): Promise<unknown>;
  summarize(input: SummaryInput, signal?: AbortSignal): Promise<unknown>;
}

/** One structured-output request, the same shape for every LLM. */
export interface JsonRequest {
  model: string;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  signal?: AbortSignal;
}

/** Sends a request and returns the model's raw JSON text. Swapped for a stub in tests. */
export type JsonTransport = (request: JsonRequest) => Promise<string>;

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface OpenAiConfig {
  /** https://api.openai.com/v1, an Azure or vLLM endpoint, or Ollama at http://localhost:11434/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ChatCompletion {
  choices?: Array<{ message?: { content?: string | null; refusal?: string | null } }>;
}
