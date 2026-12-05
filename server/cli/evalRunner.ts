import { createRng } from '../../shared/scenarios/random.js';
import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import { createSimCall } from '../../simulator/callModel.js';
import { analyzeCall } from '../analysis/analyzeCall.js';
import type { InsightProvider } from '../analysis/providers/types.js';
import type { Accuracy, EvalCase, EvalReport, EvalResult } from './types.js';

/** Failed calls from the same generator the simulators use, with their labels. */
export function buildEvalCases(count: number, seed: number): EvalCase[] {
  const rng = createRng(seed);
  const cases: EvalCase[] = [];
  const startedAt = Math.floor(Date.now() / 1000) - 3600;
  while (cases.length < count) {
    const sim = createSimCall({ pbx: 'freeswitch', rng, startedAt });
    const label = sim.scenario.label;
    if (!label || sim.outcome === 'resolved') continue;
    const callId = `eval:${cases.length + 1}`;
    const call: CallRecord = {
      callId,
      pbx: 'freeswitch',
      nativeId: sim.nativeId,
      startedAt: new Date(sim.startedAt * 1000).toISOString(),
      endedAt: new Date(sim.endedAt * 1000).toISOString(),
      outcome: sim.outcome,
      aiSec: sim.aiEndedAt - sim.answeredAt,
      queueWaitSec: 0,
      humanTalkSec: 0,
      agentId: sim.aiAgent.id,
      raw: {},
    };
    const transcript: Transcript = {
      callId,
      pbx: 'freeswitch',
      nativeId: sim.nativeId,
      language: sim.scenario.language,
      agentId: sim.aiAgent.id,
      agentModel: sim.aiAgent.model,
      botVersion: sim.botVersion,
      turns: sim.turns.map((turn, index) => ({ index, ...turn })),
    };
    cases.push({ call, transcript, label });
  }
  return cases;
}

async function runOne(item: EvalCase, provider: InsightProvider, timeoutMs: number): Promise<EvalResult> {
  const base = { callId: item.call.callId, language: item.transcript.language, label: item.label };
  try {
    const insight = await analyzeCall(item.call, item.transcript, provider, timeoutMs);
    return {
      ...base,
      predicted: { category: insight.category, topic: insight.topic, failureTurn: insight.failureTurn },
      error: null,
    };
  } catch (error) {
    return { ...base, predicted: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Runs the cases with a few calls in flight at once. One retry per case, as a worker would. */
export async function runEval(
  cases: EvalCase[],
  provider: InsightProvider,
  options: { concurrency: number; timeoutMs: number; onProgress?: (done: number) => void },
): Promise<EvalResult[]> {
  const results: EvalResult[] = new Array(cases.length);
  let next = 0;
  let done = 0;
  const lane = async () => {
    while (next < cases.length) {
      const index = next++;
      const item = cases[index]!;
      let result = await runOne(item, provider, options.timeoutMs);
      if (result.error) result = await runOne(item, provider, options.timeoutMs);
      results[index] = result;
      options.onProgress?.(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, options.concurrency) }, lane));
  return results;
}

const add = (map: Record<string, Accuracy>, key: string, correct: boolean) => {
  const entry = (map[key] ??= { total: 0, correct: 0 });
  entry.total += 1;
  if (correct) entry.correct += 1;
};

export function summarize(results: EvalResult[], provider: InsightProvider): EvalReport {
  const category: Accuracy = { total: 0, correct: 0 };
  const topic: Accuracy = { total: 0, correct: 0 };
  const failureTurn: Accuracy = { total: 0, correct: 0 };
  const byCategory: Record<string, Accuracy> = {};
  const byLanguage: Record<string, Accuracy> = {};
  const confusions = new Map<string, number>();

  for (const result of results) {
    const got = result.predicted;
    const categoryOk = got?.category === result.label.category;
    category.total += 1;
    topic.total += 1;
    failureTurn.total += 1;
    if (categoryOk) category.correct += 1;
    if (got?.topic === result.label.topic) topic.correct += 1;
    if (got && Math.abs(got.failureTurn - result.label.failureTurn) <= 1) failureTurn.correct += 1;
    add(byCategory, result.label.category, categoryOk);
    add(byLanguage, result.language, categoryOk);
    if (!categoryOk) {
      const pair = `${result.label.category} -> ${got?.category ?? 'rejected'}`;
      confusions.set(pair, (confusions.get(pair) ?? 0) + 1);
    }
  }

  return {
    provider: provider.id,
    model: provider.model,
    cases: results.length,
    rejected: results.filter((r) => r.predicted === null).length,
    category,
    topic,
    failureTurn,
    byCategory,
    byLanguage,
    confusions: [...confusions.entries()]
      .map(([pair, count]) => ({ pair, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

const pct = ({ total, correct }: Accuracy) => (total ? `${((100 * correct) / total).toFixed(1)}%` : 'n/a');
const row = (name: string, accuracy: Accuracy) => `  ${name.padEnd(26)} ${pct(accuracy).padStart(6)}  (${accuracy.correct}/${accuracy.total})`;

export function formatReport(report: EvalReport): string {
  const lines = [
    `Provider ${report.provider} (${report.model}), ${report.cases} failed calls, ${report.rejected} rejected`,
    '',
    row('category', report.category),
    row('topic', report.topic),
    row('failure turn (within 1)', report.failureTurn),
    '',
    'Category accuracy by true category',
    ...Object.entries(report.byCategory)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, accuracy]) => row(name, accuracy)),
    '',
    'Category accuracy by language',
    ...Object.entries(report.byLanguage).map(([name, accuracy]) => row(name, accuracy)),
  ];
  if (report.confusions.length) {
    lines.push('', 'Most common mistakes (expected -> got)');
    lines.push(...report.confusions.map(({ pair, count }) => `  ${String(count).padStart(4)}  ${pair}`));
  }
  return lines.join('\n');
}
