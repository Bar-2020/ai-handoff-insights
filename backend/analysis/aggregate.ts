import { aiFinished, FAILURE_CATEGORIES, handoffTypeOf, isHandoff } from '../../shared/taxonomy.js';
import type { AgentRow, InsightsResponse, Kpis, ReasonDetail, ReasonRow, TrendPoint } from '../../shared/types/api.types.js';
import type { CallRecord } from '../../shared/types/call.types.js';
import type { CallInsight, TimeRange, Topic } from '../../shared/types/insight.types.js';
import type { AggregateInput, GapTally, PeriodData, SummaryGroup, Window } from './types.js';

const RANGE_MS: Record<TimeRange, number> = { '24h': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 };

/** The selected range and the same-length range right before it, for the change arrows. */
export function windowFor(range: TimeRange, now: Date): Window {
  const length = RANGE_MS[range];
  return { from: new Date(now.getTime() - length), to: now, previousFrom: new Date(now.getTime() - 2 * length) };
}

/** Agent id shown for calls whose PBX record named no AI agent. */
export const UNKNOWN_AGENT = 'unknown';

/** Keeps one agent's calls (and their insights). */
export function forAgent(data: PeriodData, agentId: string | null): PeriodData {
  if (!agentId) return data;
  // Calls the PBX did not tag are listed as "unknown" (see computeAgents), so that filter must find them.
  const calls = data.calls.filter((call) => (call.agentId ?? UNKNOWN_AGENT) === agentId);
  const ids = new Set(calls.map((call) => call.callId));
  return { calls, insights: data.insights.filter((insight) => ids.has(insight.callId)) };
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

export function computeKpis({ calls, insights }: PeriodData): Kpis {
  const resolved = calls.filter((c) => aiFinished(c.outcome)).length;
  const handoffs = calls.filter((c) => isHandoff(c.outcome)).length;
  return {
    totalCalls: calls.length,
    containmentRate: ratio(resolved, calls.length),
    handoffsPer100: ratio(handoffs, calls.length) * 100,
    humanMinutes: calls.reduce((sum, c) => sum + c.humanTalkSec, 0) / 60,
    forcedShare: ratio(insights.filter((i) => i.handoffType === 'forced').length, insights.length),
  };
}

function countBy<T, K extends string>(items: T[], key: (item: T) => K): Map<K, number> {
  const counts = new Map<K, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

/**
 * Counts the specific gaps in a group of insights. Details are grouped
 * ignoring case and spacing; insights stored before details existed are left out.
 */
export function computeDetails(group: CallInsight[], limit = 8): ReasonDetail[] {
  // One pass: a count and the newest insight per gap.
  const byKey = new Map<string, GapTally>();
  for (const insight of group) {
    const key = insight.detail.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!key) continue;
    const seen = byKey.get(key);
    if (!seen) byKey.set(key, { count: 1, newest: insight });
    else {
      seen.count += 1;
      if (insight.analyzedAt > seen.newest.analyzedAt) seen.newest = insight;
    }
  }
  return [...byKey.values()]
    .map(({ count, newest }) => ({ detail: newest.detail, count, share: ratio(count, group.length), exampleCallId: newest.callId }))
    .sort((a, b) => b.count - a.count || a.detail.localeCompare(b.detail))
    .slice(0, limit);
}

/** The leaderboard: one row per failure reason, biggest first. */
export function computeReasons(current: PeriodData, previous: PeriodData): ReasonRow[] {
  const humanSecById = new Map(current.calls.map((c) => [c.callId, c.humanTalkSec]));
  const previousCounts = countBy(previous.insights, (i) => i.category);
  const rows: ReasonRow[] = [];

  for (const category of FAILURE_CATEGORIES) {
    const group = current.insights.filter((i) => i.category === category);
    const previousCount = previousCounts.get(category) ?? 0;
    if (group.length === 0 && previousCount === 0) continue;
    const topics = [...countBy(group, (i) => i.topic)]
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
    // Newest first, one per distinct text: many calls quote the same scripted bot line.
    const seen = new Set<string>();
    const quotes = [...group]
      .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))
      .filter((i) => !seen.has(i.evidenceQuote) && seen.add(i.evidenceQuote))
      .slice(0, 3)
      .map((i) => ({ callId: i.callId, quote: i.evidenceQuote, language: i.language }));
    rows.push({
      category,
      handoffType: handoffTypeOf(category),
      count: group.length,
      share: ratio(group.length, current.insights.length),
      previousCount,
      previousShare: ratio(previousCount, previous.insights.length),
      humanMinutes: group.reduce((sum, i) => sum + (humanSecById.get(i.callId) ?? 0), 0) / 60,
      topics,
      details: computeDetails(group),
      quotes,
    });
  }
  return rows.sort((a, b) => b.count - a.count || b.previousCount - a.previousCount);
}

/** Containment per hour (24h range) or per day (longer ranges), in UTC. */
export function computeTrend(calls: CallRecord[], range: TimeRange, window: Window): TrendPoint[] {
  const step = range === '24h' ? 3_600_000 : 86_400_000;
  const start = Math.floor(window.from.getTime() / step) * step;
  const buckets = new Map<number, { calls: number; resolved: number }>();
  for (let t = start; t < window.to.getTime(); t += step) buckets.set(t, { calls: 0, resolved: 0 });
  for (const call of calls) {
    const bucket = buckets.get(Math.floor(Date.parse(call.startedAt) / step) * step);
    if (!bucket) continue;
    bucket.calls += 1;
    if (aiFinished(call.outcome)) bucket.resolved += 1;
  }
  return [...buckets].map(([t, b]) => ({ bucket: new Date(t).toISOString(), calls: b.calls, containmentRate: ratio(b.resolved, b.calls) }));
}

/** One row per AI agent, so their weak spots can be compared. Ignores the agent filter. */
export function computeAgents(data: PeriodData, models: Record<string, string>): AgentRow[] {
  const insightById = new Map(data.insights.map((i) => [i.callId, i]));
  const byAgent = new Map<string, PeriodData>();
  for (const call of data.calls) {
    const agentId = call.agentId ?? UNKNOWN_AGENT;
    const own = byAgent.get(agentId) ?? { calls: [], insights: [] };
    own.calls.push(call);
    const insight = insightById.get(call.callId);
    if (insight) own.insights.push(insight);
    byAgent.set(agentId, own);
  }
  return [...byAgent]
    .map(([agentId, own]) => {
      const kpis = computeKpis(own);
      const top = [...countBy(own.insights, (i) => i.category)].sort((a, b) => b[1] - a[1])[0];
      return {
        agentId,
        agentModel: models[agentId] ?? null,
        calls: kpis.totalCalls,
        containmentRate: kpis.containmentRate,
        forcedShare: kpis.forcedShare,
        topCategory: top?.[0] ?? null,
        topCategoryShare: ratio(top?.[1] ?? 0, own.insights.length),
      };
    })
    .sort((a, b) => b.calls - a.calls);
}

/** The groups the fixes summary is written from: avoidable reasons by topic, biggest first. */
export function summaryGroups({ calls, insights }: PeriodData, limit = 5): SummaryGroup[] {
  const humanSecById = new Map(calls.map((c) => [c.callId, c.humanTalkSec]));
  const groups = new Map<string, CallInsight[]>();
  for (const insight of insights) {
    if (insight.handoffType !== 'forced') continue;
    const key = `${insight.category}/${insight.topic}`;
    groups.set(key, [...(groups.get(key) ?? []), insight]);
  }
  return [...groups.values()]
    .sort((a, b) => b.length - a.length)
    .slice(0, limit)
    .map((group) => {
      const first = group[0]!;
      const unique = (values: string[]) => [...new Set(values)].slice(0, 3);
      return {
        category: first.category,
        topic: first.topic as Topic,
        calls: group.length,
        humanMinutes: Math.round(group.reduce((sum, i) => sum + (humanSecById.get(i.callId) ?? 0), 0) / 60),
        quotes: unique(group.map((i) => i.evidenceQuote)),
        fixIdeas: unique(group.map((i) => i.suggestedFix)),
        details: computeDetails(group, 3).map((d) => d.detail),
      };
    });
}

/** Everything on the dashboard except the summary text, computed in code from stored rows. */
export function aggregate(input: AggregateInput): Omit<InsightsResponse, 'summary' | 'nextSummaryAt'> {
  const window = windowFor(input.range, input.now);
  const current = forAgent(input.current, input.agent);
  const previous = forAgent(input.previous, input.agent);
  return {
    range: input.range,
    agent: input.agent,
    computedAt: input.now.toISOString(),
    kpis: computeKpis(current),
    previousKpis: computeKpis(previous),
    failedCalls: current.calls.filter((c) => !aiFinished(c.outcome)).length,
    analyzedCalls: current.insights.length,
    reasons: computeReasons(current, previous),
    trend: computeTrend(current.calls, input.range, window),
    agents: computeAgents(input.current, input.agentModels),
  };
}
