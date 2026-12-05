import { buildAnalyzePrompt, buildSummaryPrompt } from '../prompt.js';
import { insightDraftSchema, providerSchema, summaryDraftSchema } from '../schema.js';
import type { AnalyzeInput, Prompt, SummaryInput } from '../types.js';
import type { InsightProvider, JsonRequest, JsonTransport } from './types.js';

export interface OpenAiConfig {
  /** https://api.openai.com/v1, an Azure or vLLM endpoint, or Ollama at http://localhost:11434/v1 */
  baseUrl: string;
  apiKey: string;
  model: string;
}

interface ChatCompletion {
  choices?: Array<{ message?: { content?: string | null; refusal?: string | null } }>;
}

/** POST /chat/completions with a strict JSON schema response format. */
function chatCompletionsTransport(config: OpenAiConfig, fetchFn: typeof fetch): JsonTransport {
  return async (request: JsonRequest) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
    const res = await fetchFn(`${config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      signal: request.signal,
      body: JSON.stringify({
        model: request.model,
        temperature: 0,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: request.schemaName, schema: request.schema, strict: true },
        },
      }),
    });
    if (!res.ok) throw new Error(`OpenAI-compatible API returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as ChatCompletion;
    const message = body.choices?.[0]?.message;
    if (message?.refusal) throw new Error(`model refused: ${message.refusal}`);
    if (!message?.content) throw new Error('empty answer');
    return message.content;
  };
}

const INSIGHT_SCHEMA = providerSchema(insightDraftSchema);
const SUMMARY_SCHEMA = providerSchema(summaryDraftSchema);

export class OpenAiCompatibleProvider implements InsightProvider {
  readonly id = 'openai';
  readonly label = 'OpenAI-compatible';
  private readonly transport: JsonTransport;

  constructor(
    private readonly config: OpenAiConfig,
    fetchFn: typeof fetch = fetch,
  ) {
    this.transport = chatCompletionsTransport(config, fetchFn);
  }

  get model(): string {
    return this.config.model;
  }

  /** A model is required. A key is required only for the hosted OpenAI API. */
  isConfigured(): boolean {
    if (!this.config.model || !this.config.baseUrl) return false;
    return Boolean(this.config.apiKey) || !this.config.baseUrl.includes('api.openai.com');
  }

  analyzeCall(input: AnalyzeInput, signal?: AbortSignal): Promise<unknown> {
    return this.ask(buildAnalyzePrompt(input), 'call_insight', INSIGHT_SCHEMA, signal);
  }

  summarize(input: SummaryInput, signal?: AbortSignal): Promise<unknown> {
    return this.ask(buildSummaryPrompt(input), 'fixes_summary', SUMMARY_SCHEMA, signal);
  }

  private async ask(prompt: Prompt, schemaName: string, schema: Record<string, unknown>, signal?: AbortSignal) {
    if (!this.isConfigured()) throw new Error('OpenAI-compatible provider is not configured: set OPENAI_MODEL and OPENAI_API_KEY');
    const text = await this.transport({ model: this.model, ...prompt, schemaName, schema, signal });
    return JSON.parse(text) as unknown;
  }
}
