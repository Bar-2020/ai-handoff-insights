import type { Language } from '../types/call.types.js';
import { between, pickOne, pickWeighted } from './random.js';
import { FILLERS, PLAN_PRICES, SCENARIO_TEMPLATES } from './templates.js';
import type { GeneratedScenario, Rng, ScenarioTemplate } from './types.js';

/** Expected caller mix for an Israeli contact center. */
export const LANGUAGE_WEIGHTS: Record<Language, number> = { he: 0.7, en: 0.3 };

const LANGUAGES = Object.keys(LANGUAGE_WEIGHTS) as Language[];

function money(value: number, language: Language): string {
  if (language === 'he') return `${value} ש"ח`;
  return `₪${value}`;
}

function amount(rng: Rng, language: Language): string {
  return money(between(rng, 69, 249), language);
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
  // The price follows the speed: a plan costs the same in every call.
  const speedIndex = between(rng, 0, PLAN_PRICES.length - 1);
  const values = {
    speed: FILLERS.speed[language][speedIndex] ?? '',
    price: money(PLAN_PRICES[speedIndex] ?? 0, language),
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
