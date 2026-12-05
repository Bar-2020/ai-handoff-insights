import { GoogleGenAI } from '@google/genai';
import { buildAnalyzePrompt, buildSummaryPrompt } from '../prompt.js';
import { insightDraftSchema, providerSchema, summaryDraftSchema } from '../schema.js';
import type { AnalyzeInput, Prompt, SummaryInput } from '../types.js';
import type { InsightProvider, JsonRequest, JsonTransport } from './types.js';

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

/** Calls the Gemini API with a JSON schema, so the answer comes back as JSON. */
function geminiTransport(apiKey: string): JsonTransport {
  const client = new GoogleGenAI({ apiKey });
  return async (request: JsonRequest) => {
    const response = await client.models.generateContent({
      model: request.model,
      contents: request.user,
      config: {
        systemInstruction: request.system,
        responseMimeType: 'application/json',
        responseJsonSchema: request.schema,
        temperature: 0,
        abortSignal: request.signal,
      },
    });
    const text = response.text;
    if (!text) throw new Error('Gemini returned an empty answer');
    return text;
  };
}

const INSIGHT_SCHEMA = providerSchema(insightDraftSchema);
const SUMMARY_SCHEMA = providerSchema(summaryDraftSchema);

export class GeminiProvider implements InsightProvider {
  readonly id = 'gemini';
  readonly label = 'Gemini';
  private transport: JsonTransport | null;

  constructor(
    private readonly config: GeminiConfig,
    transport?: JsonTransport,
  ) {
    this.transport = transport ?? null;
  }

  get model(): string {
    return this.config.model;
  }

  isConfigured(): boolean {
    return Boolean(this.config.apiKey && this.config.model);
  }

  analyzeCall(input: AnalyzeInput, signal?: AbortSignal): Promise<unknown> {
    return this.ask(buildAnalyzePrompt(input), 'call_insight', INSIGHT_SCHEMA, signal);
  }

  summarize(input: SummaryInput, signal?: AbortSignal): Promise<unknown> {
    return this.ask(buildSummaryPrompt(input), 'fixes_summary', SUMMARY_SCHEMA, signal);
  }

  private async ask(prompt: Prompt, schemaName: string, schema: Record<string, unknown>, signal?: AbortSignal) {
    if (!this.isConfigured()) throw new Error('Gemini is not configured: set GEMINI_API_KEY');
    this.transport ??= geminiTransport(this.config.apiKey);
    const text = await this.transport({ model: this.model, ...prompt, schemaName, schema, signal });
    return JSON.parse(text) as unknown;
  }
}
