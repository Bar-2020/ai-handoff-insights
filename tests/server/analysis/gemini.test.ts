import { describe, expect, it } from 'vitest';
import { GeminiProvider } from '../../../server/analysis/providers/gemini.js';
import type { JsonRequest } from '../../../server/analysis/providers/types.js';
import type { AnalyzeInput } from '../../../server/analysis/types.js';

const input: AnalyzeInput = {
  callId: 'freeswitch:1',
  language: 'he',
  outcome: 'handoff_answered',
  agentId: 'residential',
  agentModel: 'small-fast-v2',
  aiSec: 30,
  turns: [{ index: 0, speaker: 'bot', text: 'שלום', atSec: 0 }],
};

describe('GeminiProvider', () => {
  it('sends the prompt with a JSON schema and parses the answer', async () => {
    const requests: JsonRequest[] = [];
    const provider = new GeminiProvider({ apiKey: 'key', model: 'gemini-test' }, async (request) => {
      requests.push(request);
      return '{"category":"other"}';
    });
    expect(await provider.analyzeCall(input)).toEqual({ category: 'other' });
    expect(requests[0]).toMatchObject({ model: 'gemini-test', schemaName: 'call_insight' });
    expect(requests[0]?.user).toContain('[0] bot: שלום');
    expect(JSON.stringify(requests[0]?.schema)).toContain('missing_knowledge');
  });

  it('is not configured without a key', async () => {
    const provider = new GeminiProvider({ apiKey: '', model: 'gemini-test' });
    expect(provider.isConfigured()).toBe(false);
    await expect(provider.analyzeCall(input)).rejects.toThrow(/GEMINI_API_KEY/);
  });

  it('surfaces non-JSON answers as errors', async () => {
    const provider = new GeminiProvider({ apiKey: 'key', model: 'm' }, async () => 'Sorry, I cannot help.');
    await expect(provider.analyzeCall(input)).rejects.toThrow(SyntaxError);
  });
});
