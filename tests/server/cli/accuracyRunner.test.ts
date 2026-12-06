import { describe, expect, it } from 'vitest';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import type { InsightProvider } from '../../../server/analysis/providers/types.js';
import { buildEvalCases, formatReport, runEval, summarize } from '../../../server/cli/accuracyRunner.js';

describe('accuracy test', () => {
  it('builds labeled failed calls, repeatable by seed', () => {
    const cases = buildEvalCases(40, 3);
    expect(cases).toHaveLength(40);
    expect(cases.every((c) => c.call.outcome !== 'resolved')).toBe(true);
    expect(buildEvalCases(40, 3).map((c) => c.label)).toEqual(cases.map((c) => c.label));
  });

  it('scores the mock provider against the labels', async () => {
    const provider = new MockProvider();
    const results = await runEval(buildEvalCases(60, 1), provider, { concurrency: 3, timeoutMs: 1000 });
    const report = summarize(results, provider);
    expect(report.cases).toBe(60);
    expect(report.category.correct).toBe(60);
    expect(formatReport(report)).toContain('Category accuracy by language');
  });

  it('counts a provider that always errors as rejected, after one retry', async () => {
    let calls = 0;
    const broken: InsightProvider = {
      id: 'openai',
      label: 'Broken',
      model: 'none',
      isConfigured: () => true,
      analyzeCall: async () => {
        calls += 1;
        throw new Error('quota exceeded');
      },
      summarize: async () => {
        throw new Error('quota exceeded');
      },
    };
    const report = summarize(await runEval(buildEvalCases(5, 1), broken, { concurrency: 2, timeoutMs: 1000 }), broken);
    expect(calls).toBe(10);
    expect(report.rejected).toBe(5);
    expect(report.confusions[0]?.pair).toMatch(/-> rejected$/);
  });
});
