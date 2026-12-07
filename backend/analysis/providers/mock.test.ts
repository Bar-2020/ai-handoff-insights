import { describe, expect, it } from 'vitest';
import { createRng } from '../../../shared/scenarios/random.js';
import { buildScenario } from '../../../shared/scenarios/scenarios.js';
import { SCENARIO_TEMPLATES } from '../../../shared/scenarios/templates.js';
import type { Language } from '../../../shared/types/call.types.js';
import { insightDraftSchema } from '../schema.js';
import type { AnalyzeInput } from '../types.js';
import { MockProvider } from './mock.js';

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
    const draft = await provider.analyzeCall(inputFor('fiber_bundle_price_missing_knowledge', 'he'));
    expect(insightDraftSchema.safeParse(draft).success).toBe(true);
  });

  it('names the specific gap in English, whatever the call language', async () => {
    const detailOf = async (templateId: string, language: Language) =>
      ((await provider.analyzeCall(inputFor(templateId, language))) as { detail: string }).detail;
    for (const language of ['he', 'en'] as const) {
      expect(await detailOf('fiber_bundle_price_missing_knowledge', language)).toBe('Bundle price: fiber with TV and a Wi-Fi extender');
      expect(await detailOf('fiber_discount_stack_missing_knowledge', language)).toBe('Final price with loyalty and student discounts combined');
      expect(await detailOf('bill_proration_missing_knowledge', language)).toBe('Prorated charges after a mid-month plan change');
      expect(await detailOf('contract_exit_fee_missing_knowledge', language)).toBe('Exit fee for a contract with months left');
      expect(await detailOf('moving_coverage_hangup', language)).toMatch(/^Fiber coverage in (Haifa|Beersheba|Nazareth|Eilat)$/);
    }
  });

  it('tells one price gap from another under the same reason and topic', async () => {
    const details = new Set<string>();
    for (const id of ['fiber_bundle_price_missing_knowledge', 'fiber_discount_stack_missing_knowledge']) {
      details.add(((await provider.analyzeCall(inputFor(id, 'en'))) as { detail: string }).detail);
    }
    expect(details.size).toBe(2);
  });

  for (const template of SCENARIO_TEMPLATES.filter((t) => t.category)) {
    for (const language of ['he', 'en'] as const) {
      it(`labels ${template.id} in ${language}`, async () => {
        const draft = (await provider.analyzeCall(inputFor(template.id, language))) as Record<string, unknown>;
        expect(draft).toMatchObject({ category: template.category, topic: template.topic, failureTurn: template.failureTurn });
      });
    }
  }

  it('quotes the failure turn verbatim', async () => {
    const input = inputFor('refund_missing_action', 'he');
    const draft = (await provider.analyzeCall(input)) as { failureTurn: number; evidenceQuote: string };
    expect(input.turns[draft.failureTurn]?.text).toContain(draft.evidenceQuote);
  });
});
