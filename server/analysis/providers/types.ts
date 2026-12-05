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
