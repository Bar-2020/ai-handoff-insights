import type { CallOutcome } from './types/call.types.js';
import type { FailureCategory, HandoffType, Topic } from './types/insight.types.js';

export const FAILURE_CATEGORIES: readonly FailureCategory[] = [
  'missing_knowledge',
  'missing_action',
  'misunderstanding',
  'customer_requested_human',
  'emotional_complaint',
  'policy_required',
  'loop_stuck',
  'other',
];

export const TOPICS: readonly Topic[] = [
  'fiber_prices',
  'billing_refund',
  'router_setup',
  'internet_outage',
  'cancellation',
  'moving_address',
  'technician_appointment',
  'other',
];

export const CATEGORY_LABELS: Record<FailureCategory, string> = {
  missing_knowledge: 'Missing knowledge',
  missing_action: 'Missing action',
  misunderstanding: 'Misunderstood the caller',
  customer_requested_human: 'Caller asked for a human',
  emotional_complaint: 'Upset caller',
  policy_required: 'Policy requires a human',
  loop_stuck: 'Stuck in a loop',
  other: 'Other',
};

export const CATEGORY_DESCRIPTIONS: Record<FailureCategory, string> = {
  missing_knowledge: 'The AI did not have the information the caller asked for.',
  missing_action: 'The AI understood but was not allowed or able to do the task.',
  misunderstanding: 'The AI misread what the caller wanted.',
  customer_requested_human: 'The caller asked for a person without giving the AI a real chance.',
  emotional_complaint: 'The caller was angry or upset and needed a person.',
  policy_required: 'Company policy says a person must handle this.',
  loop_stuck: 'The AI repeated itself and the conversation did not move forward.',
  other: 'None of the above.',
};

/** Heading for the list of specific gaps under each reason. */
export const DETAIL_HEADINGS: Record<FailureCategory, string> = {
  missing_knowledge: 'What the AI did not know',
  missing_action: 'What the AI could not do',
  misunderstanding: 'What the AI misread',
  customer_requested_human: 'Why callers asked for a human',
  emotional_complaint: 'What upset callers',
  policy_required: 'Policies that need a person',
  loop_stuck: 'Where the AI repeated itself',
  other: 'Other reasons',
};

export const TOPIC_LABELS: Record<Topic, string> = {
  fiber_prices: 'Fiber plan prices',
  billing_refund: 'Billing refund',
  router_setup: 'Router setup',
  internet_outage: 'Internet outage',
  cancellation: 'Cancellation',
  moving_address: 'Moving address',
  technician_appointment: 'Technician appointment',
  other: 'Other',
};

const PLANNED: ReadonlySet<FailureCategory> = new Set(['policy_required', 'customer_requested_human']);

export function handoffTypeOf(category: FailureCategory): HandoffType {
  return PLANNED.has(category) ? 'planned' : 'forced';
}

export const CALL_OUTCOMES: readonly CallOutcome[] = [
  'resolved',
  'handoff_answered',
  'handoff_abandoned',
  'abandoned_ai',
];

export function aiFinished(outcome: CallOutcome): boolean {
  return outcome === 'resolved';
}

export function isHandoff(outcome: CallOutcome): boolean {
  return outcome === 'handoff_answered' || outcome === 'handoff_abandoned';
}
