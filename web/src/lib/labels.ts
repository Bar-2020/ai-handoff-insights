import type { CallOutcome } from '../api/types';

export const OUTCOME_LABELS: Record<CallOutcome, string> = {
  resolved: 'AI finished',
  handoff_answered: 'Handoff, answered',
  handoff_abandoned: 'Handoff, caller left the queue',
  abandoned_ai: 'Hung up on the AI',
};

export const PBX_LABELS = { freeswitch: 'FreeSWITCH', asterisk: 'Asterisk' } as const;
