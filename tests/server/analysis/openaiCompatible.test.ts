import { describe, expect, it } from 'vitest';
import { OpenAiCompatibleProvider } from '../../../server/analysis/providers/openaiCompatible.js';
import type { SummaryInput } from '../../../server/analysis/types.js';

const summaryInput: SummaryInput = { range: '7d', totalCalls: 10, analyzedCalls: 5, containmentPercent: 50, groups: [] };

function stubFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('OpenAiCompatibleProvider', () => {
  it('posts a strict JSON schema to /chat/completions', async () => {
    const { fn, calls } = stubFetch(200, { choices: [{ message: { content: '{"headline":"x","fixes":[]}' } }] });
    const provider = new OpenAiCompatibleProvider({ baseUrl: 'https://api.openai.com/v1/', apiKey: 'sk-test', model: 'm' }, fn);
    expect(await provider.summarize(summaryInput)).toEqual({ headline: 'x', fixes: [] });
    expect(calls[0]?.url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(calls[0]?.init.body));
    expect(body.response_format.json_schema).toMatchObject({ name: 'fixes_summary', strict: true });
    expect((calls[0]?.init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
  });

  it('works without a key for a local server such as Ollama', () => {
    const local = new OpenAiCompatibleProvider({ baseUrl: 'http://localhost:11434/v1', apiKey: '', model: 'qwen3' });
    const hosted = new OpenAiCompatibleProvider({ baseUrl: 'https://api.openai.com/v1', apiKey: '', model: 'm' });
    expect(local.isConfigured()).toBe(true);
    expect(hosted.isConfigured()).toBe(false);
  });

  it('reports HTTP errors and refusals', async () => {
    const config = { baseUrl: 'http://llm.local/v1', apiKey: '', model: 'm' };
    await expect(new OpenAiCompatibleProvider(config, stubFetch(429, 'rate limited').fn).summarize(summaryInput)).rejects.toThrow(/429/);
    const refusal = stubFetch(200, { choices: [{ message: { content: null, refusal: 'no' } }] });
    await expect(new OpenAiCompatibleProvider(config, refusal.fn).summarize(summaryInput)).rejects.toThrow(/refused/);
  });
});
