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

/** Ground truth for the eval. Only for calls the AI did not finish. */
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
