import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';

export function makeCall(overrides: Partial<CallRecord> = {}): CallRecord {
  const nativeId = overrides.nativeId ?? 'a1b2c3';
  const pbx = overrides.pbx ?? 'freeswitch';
  return {
    callId: `${pbx}:${nativeId}`,
    pbx,
    nativeId,
    startedAt: '2026-12-01T10:00:00.000Z',
    endedAt: '2026-12-01T10:03:00.000Z',
    outcome: 'handoff_answered',
    aiSec: 40,
    queueWaitSec: 20,
    humanTalkSec: 120,
    agentId: 'residential',
    raw: {},
    ...overrides,
  };
}

export function makeTranscript(overrides: Partial<Transcript> = {}): Transcript {
  const nativeId = overrides.nativeId ?? 'a1b2c3';
  const pbx = overrides.pbx ?? 'freeswitch';
  return {
    callId: `${pbx}:${nativeId}`,
    pbx,
    nativeId,
    language: 'en',
    agentId: 'residential',
    agentModel: 'small-fast-v2',
    botVersion: 'v1',
    turns: [
      { index: 0, speaker: 'bot', text: 'Hi, how can I help?', atSec: 0 },
      { index: 1, speaker: 'caller', text: 'How much is the 1 Gbps fiber plan?', atSec: 4 },
      { index: 2, speaker: 'bot', text: "I'm sorry, I don't have the current prices for that plan.", atSec: 9 },
    ],
    ...overrides,
  };
}

export function makeInsight(overrides: Partial<CallInsight> = {}): CallInsight {
  return {
    callId: 'freeswitch:a1b2c3',
    language: 'en',
    category: 'missing_knowledge',
    topic: 'fiber_prices',
    failureTurn: 2,
    evidenceQuote: "I don't have the current prices",
    detail: 'Price of the 1 Gbps fiber plan',
    rootCause: 'No price data.',
    suggestedFix: 'Add prices.',
    confidence: 0.9,
    handoffType: 'forced',
    provider: 'mock',
    model: 'rules-v1',
    analyzedAt: '2026-12-01T10:05:00.000Z',
    ...overrides,
  };
}
