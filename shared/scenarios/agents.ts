import type { FailureCategory } from '../types/insight.types.js';

/**
 * AI agent profiles in the synthetic data. A contact center often runs more
 * than one: a small, cheap model for high-volume home customers and a larger
 * model for business customers. Each has its own weak spots.
 */
export interface AiAgentProfile {
  id: string;
  model: string;
  audience: string;
  /** Share of all calls this agent answers. */
  trafficShare: number;
  /** Multiplies scenario weights, so each agent fails in its own way. */
  weightFactor: Partial<Record<FailureCategory | 'resolved', number>>;
}

export const AI_AGENTS: readonly AiAgentProfile[] = [
  {
    id: 'residential',
    model: 'small-fast-v2',
    audience: 'Home customers',
    trafficShare: 0.7,
    // The small model misreads callers and repeats itself more often.
    weightFactor: { misunderstanding: 1.6, loop_stuck: 1.6, resolved: 0.9 },
  },
  {
    id: 'business',
    model: 'large-reasoning-v1',
    audience: 'Business customers',
    trafficShare: 0.3,
    // The large model understands well, but hits missing tools and policy limits.
    weightFactor: { misunderstanding: 0.3, loop_stuck: 0.3, missing_action: 1.3, policy_required: 1.5, resolved: 1.4 },
  },
];
