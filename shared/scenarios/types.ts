import type { Language, Speaker } from '../types/call.types.js';
import type { FailureCategory, Topic } from '../types/insight.types.js';

export type Localized = Record<Language, string>;

export interface LineTemplate {
  speaker: Speaker;
  text: Localized;
}

/** How the AI part of the call ends. */
export type ScenarioEnding = 'resolved' | 'handoff' | 'hangup';

export interface ScenarioTemplate {
  id: string;
  topic: Topic;
  /** null when the AI resolves the call. */
  category: FailureCategory | null;
  ending: ScenarioEnding;
  /** Relative frequency. */
  weight: number;
  /** Turn index (greeting is 0) that shows why the AI failed. */
  failureTurn: number | null;
  lines: LineTemplate[];
}

/** Ground truth for the accuracy test. Only for calls the AI did not finish. */
export interface ScenarioLabel {
  category: FailureCategory;
  topic: Topic;
  failureTurn: number;
}

export interface GeneratedScenario {
  templateId: string;
  language: Language;
  ending: ScenarioEnding;
  turns: Array<{ speaker: Speaker; text: string }>;
  label: ScenarioLabel | null;
}

export type Rng = () => number;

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
