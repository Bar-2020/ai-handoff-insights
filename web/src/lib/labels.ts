import type { CallOutcome } from '../api/types';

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
