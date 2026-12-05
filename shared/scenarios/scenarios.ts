import type { Language } from '../types/call.types.js';
import { between, pickOne, pickWeighted, type Rng } from './random.js';
import { FILLERS, SCENARIO_TEMPLATES } from './templates.js';
import type { GeneratedScenario, ScenarioTemplate } from './types.js';

/** Expected caller mix for an Israeli contact center. */
export const LANGUAGE_WEIGHTS: Record<Language, number> = { he: 0.6, en: 0.3, ar: 0.1 };

const LANGUAGES = Object.keys(LANGUAGE_WEIGHTS) as Language[];

function amount(rng: Rng, language: Language): string {
  const value = between(rng, 69, 249);
  if (language === 'he') return `${value} ש"ח`;
  if (language === 'ar') return `${value} شيكل`;
  return `₪${value}`;
}

function phone(rng: Rng): string {
  const digits = Array.from({ length: 7 }, () => between(rng, 0, 9)).join('');
  return `05${between(rng, 0, 8)}-${digits}`;
}

function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

export function buildScenario(template: ScenarioTemplate, language: Language, rng: Rng): GeneratedScenario {
  // One value per placeholder per call, so repeated mentions stay consistent.
  const values = {
    speed: pickOne(rng, FILLERS.speed[language]),
    date: pickOne(rng, FILLERS.date[language]),
    city: pickOne(rng, FILLERS.city[language]),
    amount: amount(rng, language),
    phone: phone(rng),
  };

  return {
    templateId: template.id,
    language,
    ending: template.ending,
    turns: template.lines.map((line) => ({ speaker: line.speaker, text: fill(line.text[language], values) })),
    label:
      template.category && template.failureTurn !== null
        ? { category: template.category, topic: template.topic, failureTurn: template.failureTurn }
        : null,
  };
}

/** Picks a template by weight. `weightOf` lets callers shift the mix, e.g. for a spike in one issue. */
export function generateScenario(
  rng: Rng,
  weightOf: (template: ScenarioTemplate) => number = (t) => t.weight,
): GeneratedScenario {
  const template = pickWeighted(rng, SCENARIO_TEMPLATES, weightOf);
  const language = pickWeighted(rng, LANGUAGES, (l) => LANGUAGE_WEIGHTS[l]);
  return buildScenario(template, language, rng);
}
