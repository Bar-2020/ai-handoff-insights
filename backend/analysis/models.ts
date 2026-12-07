import type { ModelTally } from '../../shared/types/api.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import type { InsightProvider } from './providers/types.js';

/** True when this provider and model wrote the insight. */
export function writtenBy(insight: Pick<CallInsight, 'provider' | 'model'>, provider: Pick<InsightProvider, 'id' | 'model'>): boolean {
  return insight.provider === provider.id && insight.model === provider.model;
}

/** Calls per model, the model that analyzed most calls first. */
export function tallyModels(insights: Array<Pick<CallInsight, 'provider' | 'model'>>): ModelTally[] {
  const tallies = new Map<string, ModelTally>();
  for (const { provider, model } of insights) {
    const key = `${provider}\n${model}`;
    const tally = tallies.get(key);
    if (tally) tally.calls += 1;
    else tallies.set(key, { provider, model, calls: 1 });
  }
  return [...tallies.values()].sort((a, b) => b.calls - a.calls || a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model));
}
