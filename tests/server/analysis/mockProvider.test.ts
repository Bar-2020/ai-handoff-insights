import { describe, expect, it } from 'vitest';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import type { AnalyzeInput } from '../../../server/analysis/types.js';
import { insightDraftSchema } from '../../../server/analysis/schema.js';
import { createRng } from '../../../shared/scenarios/random.js';
import { buildScenario } from '../../../shared/scenarios/scenarios.js';
import { SCENARIO_TEMPLATES } from '../../../shared/scenarios/templates.js';
import type { Language } from '../../../shared/types/call.types.js';

const provider = new MockProvider();

function inputFor(templateId: string, language: Language): AnalyzeInput {
  const template = SCENARIO_TEMPLATES.find((t) => t.id === templateId)!;
  const scenario = buildScenario(template, language, createRng(1));
  return {
    callId: 'test:1',
    language,
    outcome: 'handoff_answered',
    agentId: 'residential',
    agentModel: 'small-fast-v2',
    aiSec: 30,
    turns: scenario.turns.map((t, index) => ({ ...t, index, atSec: index * 5 })),
  };
}

describe('MockProvider', () => {
  it('returns drafts that pass the schema', async () => {
    const draft = await provider.analyzeCall(inputFor('fiber_prices_missing_knowledge', 'he'));
    expect(insightDraftSchema.safeParse(draft).success).toBe(true);
  });

  for (const template of SCENARIO_TEMPLATES.filter((t) => t.category)) {
    for (const language of ['he', 'en', 'ar'] as const) {
      it(`labels ${template.id} in ${language}`, async () => {
        const draft = (await provider.analyzeCall(inputFor(template.id, language))) as Record<string, unknown>;
        expect(draft).toMatchObject({ category: template.category, topic: template.topic, failureTurn: template.failureTurn });
      });
    }
  }

  it('quotes the failure turn verbatim', async () => {
    const input = inputFor('refund_missing_action', 'ar');
    const draft = (await provider.analyzeCall(input)) as { failureTurn: number; evidenceQuote: string };
    expect(input.turns[draft.failureTurn]?.text).toContain(draft.evidenceQuote);
  });
});
