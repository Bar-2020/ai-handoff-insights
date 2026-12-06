import { describe, expect, it } from 'vitest';
import { createRng } from '../../shared/scenarios/random.js';
import { generateScenario } from '../../shared/scenarios/scenarios.js';
import { SCENARIO_TEMPLATES } from '../../shared/scenarios/templates.js';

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
