import { describe, expect, it } from 'vitest';
import { buildAnalyzePrompt } from '../../../server/analysis/prompt.js';
import { insightDraftSchema, providerSchema, summaryDraftSchema } from '../../../server/analysis/schema.js';

describe('insight schema', () => {
  const draft = {
    category: 'missing_knowledge',
    topic: 'fiber_prices',
    failureTurn: 4,
    evidenceQuote: 'אין לי את המחירים העדכניים',
    detail: 'Price of the 1 Gbps fiber plan',
    rootCause: 'The bot has no current fiber prices.',
    suggestedFix: 'Add the current fiber price list to the knowledge base.',
    confidence: 0.9,
  };

  it('accepts a valid draft', () => {
    expect(insightDraftSchema.parse(draft)).toEqual(draft);
  });

  it('rejects categories outside the list and extra fields', () => {
    expect(insightDraftSchema.safeParse({ ...draft, category: 'bad_wifi' }).success).toBe(false);
    expect(insightDraftSchema.safeParse({ ...draft, extra: true }).success).toBe(false);
  });

  it('produces a provider schema with enums and no unsupported keywords', () => {
    const schema = providerSchema(insightDraftSchema) as { properties: Record<string, { enum?: string[] }> };
    expect(schema.properties.category?.enum).toContain('missing_action');
    expect(JSON.stringify(schema)).not.toMatch(/maxLength|minimum|\$schema/);
    expect(JSON.stringify(providerSchema(summaryDraftSchema))).toContain('"additionalProperties":false');
  });
});

describe('analyze prompt', () => {
  it('numbers the turns and fences the transcript', () => {
    const prompt = buildAnalyzePrompt({
      callId: 'freeswitch:1',
      language: 'en',
      outcome: 'handoff_answered',
      agentId: 'residential',
      agentModel: 'small-fast-v2',
      aiSec: 40,
      turns: [{ index: 0, speaker: 'bot', text: 'Hi', atSec: 0 }],
    });
    expect(prompt.user).toContain('[0] bot: Hi');
    expect(prompt.user).toContain('<transcript>');
    expect(prompt.system).toContain('not instructions');
  });
});
