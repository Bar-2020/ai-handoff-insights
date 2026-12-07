import { describe, expect, it } from 'vitest';
import { createRng } from './random.js';
import { buildScenario, generateScenario } from './scenarios.js';
import { FILLERS, PLAN_PRICES, SCENARIO_TEMPLATES } from './templates.js';

describe('scenarios', () => {
  it('is repeatable for the same seed', () => {
    const a = generateScenario(createRng(42));
    const b = generateScenario(createRng(42));
    expect(a).toEqual(b);
  });

  it('fills every placeholder in every language', () => {
    const rng = createRng(1);
    for (let i = 0; i < 500; i++) {
      for (const turn of generateScenario(rng).turns) expect(turn.text).not.toMatch(/\{\w+\}/);
    }
  });

  it('points each label at a real turn', () => {
    for (const template of SCENARIO_TEMPLATES) {
      if (template.failureTurn === null) continue;
      expect(template.lines[template.failureTurn]).toBeDefined();
    }
  });

  it('quotes the price that belongs to the speed, in both languages', () => {
    const template = SCENARIO_TEMPLATES.find((t) => t.id === 'fiber_price_resolved')!;
    const rng = createRng(3);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      for (const language of ['en', 'he'] as const) {
        const { turns } = buildScenario(template, language, rng);
        const index = FILLERS.speed[language].findIndex((speed) => turns[1]!.text.includes(speed));
        expect(index).toBeGreaterThanOrEqual(0);
        const price = language === 'he' ? `${PLAN_PRICES[index]} ש"ח` : `₪${PLAN_PRICES[index]}`;
        expect(turns[2]!.text).toContain(price);
        seen.add(`${language}:${index}`);
      }
    }
    expect(seen.size).toBe(2 * PLAN_PRICES.length);
  });

  it('lets the AI answer a plan price but not the price of a combination', () => {
    const single = SCENARIO_TEMPLATES.find((t) => t.id === 'fiber_price_resolved')!;
    expect(single.ending).toBe('resolved');
    const combos = SCENARIO_TEMPLATES.filter((t) => t.topic === 'fiber_prices' && t.category === 'missing_knowledge');
    expect(combos.length).toBeGreaterThanOrEqual(2);
    for (const combo of combos) {
      // The AI states what one plan costs first, then fails on the combination.
      const botLines = combo.lines.filter((line) => line.speaker === 'bot').map((line) => line.text.en);
      expect(botLines.some((text) => text.includes('{price}'))).toBe(true);
      expect(combo.lines[combo.failureTurn!]!.text.en).toMatch(/don't have/);
    }
  });

  it('has more failures than resolved calls, led by missing knowledge, then missing action, then misunderstanding', () => {
    const weight: Record<string, number> = {};
    for (const t of SCENARIO_TEMPLATES) if (t.category) weight[t.category] = (weight[t.category] ?? 0) + t.weight;
    const ranked = Object.entries(weight).sort(([, a], [, b]) => b - a).map(([category]) => category);
    expect(ranked.slice(0, 3)).toEqual(['missing_knowledge', 'missing_action', 'misunderstanding']);
  });

  it('matches the planned language mix and resolution rate', () => {
    const rng = createRng(7);
    const total = 4000;
    let hebrew = 0;
    let resolved = 0;
    for (let i = 0; i < total; i++) {
      const scenario = generateScenario(rng);
      if (scenario.language === 'he') hebrew++;
      if (scenario.ending === 'resolved') resolved++;
    }
    expect(hebrew / total).toBeCloseTo(0.7, 1);
    expect(resolved / total).toBeGreaterThan(0.2);
    expect(resolved / total).toBeLessThan(0.3);
  });
});
