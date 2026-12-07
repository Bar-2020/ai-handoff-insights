import type { CallOutcome, TimeRange } from '../api/types';

export const OUTCOME_LABELS: Record<CallOutcome, string> = {
  resolved: 'AI finished',
  handoff_answered: 'Handoff, answered',
  handoff_abandoned: 'Handoff, caller left the queue',
  abandoned_ai: 'Hung up on the AI',
};

const PBX_LABELS: Record<string, string> = { freeswitch: 'FreeSWITCH' };

/** Display name of a phone system. Rows stored by an older version may name one this version does not know. */
export function pbxLabel(pbx: string): string {
  return PBX_LABELS[pbx] ?? pbx;
}

export const RANGE_LABELS: Record<TimeRange, string> = {
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
};

const PROVIDER_LABELS: Record<string, string> = {
  mock: 'Mock (offline rules)',
  gemini: 'Gemini',
  openai: 'OpenAI-compatible',
};

/** Display name of an analysis model provider. Insights saved by another version may name one this version does not know. */
export function providerLabel(provider: string): string {
  return PROVIDER_LABELS[provider] ?? provider;
}
