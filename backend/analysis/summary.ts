import { CATEGORY_LABELS, TOPIC_LABELS } from '../../shared/taxonomy.js';
import type { FixSuggestion, Summary } from '../../shared/types/insight.types.js';
import type { StoredSummary } from '../store/types.js';
import { computeKpis, summaryGroups } from './aggregate.js';
import { summaryDraftSchema } from './schema.js';
import type { PeriodData, SummaryDraft, SummaryGroup, SummaryInput, SummaryRequest } from './types.js';

/** Every number in the text must appear in the input. Catches invented figures. */
export function findUngroundedNumbers(text: string, input: unknown): string[] {
  const allowed = new Set(JSON.stringify(input).match(/\d+(?:\.\d+)?/g) ?? []);
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !allowed.has(n));
}

/** Checks a provider's draft: schema, only the groups we sent, no made-up numbers. */
export function checkDraft(raw: unknown, input: SummaryInput): SummaryDraft {
  const draft = summaryDraftSchema.parse(raw);
  const known = new Set(input.groups.map((g) => `${g.category}/${g.topic}`));
  for (const fix of draft.fixes) {
    if (!known.has(`${fix.category}/${fix.topic}`)) throw new Error(`fix for an unknown group: ${fix.category}/${fix.topic}`);
  }
  const text = [draft.headline, ...draft.fixes.flatMap((f) => [f.title, f.action])].join(' ');
  const invented = findUngroundedNumbers(text, input);
  if (invented.length) throw new Error(`numbers not in the input: ${invented.join(', ')}`);
  return draft;
}

/** The schema's limit for a fix action. */
const MAX_ACTION = 500;

/**
 * Adds the most common specific gaps to a fix, so it says exactly what to add
 * or change. Ends the fix as a sentence first, and adds only as many gaps as
 * fit in an action.
 */
export function withDetails(action: string, details: string[]): string {
  const sentence = /[.!?]$/.test(action.trim()) ? action.trim() : `${action.trim()}.`;
  for (let n = details.length; n > 0; n--) {
    const text = `${sentence} Most common: ${details.slice(0, n).join('; ')}.`;
    if (text.length <= MAX_ACTION) return text;
  }
  return sentence.slice(0, MAX_ACTION);
}

/** Plain summary from the numbers alone. Used when there is nothing to send or the provider's draft fails the checks. */
export function templateDraft(groups: SummaryGroup[]): SummaryDraft {
  const top = groups[0];
  return {
    headline: top
      ? `${CATEGORY_LABELS[top.category]} on ${TOPIC_LABELS[top.topic].toLowerCase()} is the biggest avoidable reason for handoffs.`
      : 'No avoidable handoffs in this period.',
    fixes: groups.map((g) => ({
      category: g.category,
      topic: g.topic,
      title: `${CATEGORY_LABELS[g.category]}: ${TOPIC_LABELS[g.topic]}`,
      action: withDetails(g.fixIdeas[0] ?? 'Review these calls.', g.details),
    })),
  };
}

/**
 * The wording depends only on which groups are on top, their fix ideas and
 * which gaps they hold, not on live counts. Gaps are compared as a sorted set
 * of lowercased text, so a gap moving up a place or a new spelling of the same
 * gap does not pay for a new summary.
 */
export function signatureOf(groups: SummaryGroup[]): string {
  const gapSet = (details: string[]) => [...new Set(details.map((d) => d.replace(/\s+/g, ' ').trim().toLowerCase()))].sort();
  return JSON.stringify(groups.map((g) => [g.category, g.topic, g.fixIdeas, gapSet(g.details)]));
}

/** Numbers on the cards always come from code, even when the text is reused. */
function attachNumbers(draft: SummaryDraft, groups: SummaryGroup[], data: PeriodData): FixSuggestion[] {
  return draft.fixes.flatMap((fix) => {
    const group = groups.find((g) => g.category === fix.category && g.topic === fix.topic);
    if (!group) return [];
    const example = data.insights.find((i) => i.category === fix.category && i.topic === fix.topic && i.evidenceQuote === group.quotes[0]);
    return [{ ...fix, calls: group.calls, humanMinutes: group.humanMinutes, exampleQuote: group.quotes[0] ?? '', exampleCallId: example?.callId ?? '' }];
  });
}

/**
 * Builds the "top fixes" summary. The provider is asked only when the top
 * groups changed since the last summary (or the provider changed); otherwise
 * the old text is kept and only the numbers are refreshed.
 */
export async function buildSummary(request: SummaryRequest): Promise<StoredSummary> {
  const { data, provider, previous } = request;
  const groups = summaryGroups(data);
  const kpis = computeKpis(data);
  const signature = signatureOf(groups);
  const base = { range: request.range, agent: request.agent, generatedAt: request.now.toISOString(), signature };

  if (previous && previous.signature === signature && previous.provider === provider.id) {
    return { ...previous, ...base, fixes: attachNumbers(previous, groups, data) };
  }

  const input: SummaryInput = {
    range: request.range,
    totalCalls: kpis.totalCalls,
    analyzedCalls: data.insights.length,
    containmentPercent: Math.round(kpis.containmentRate * 100),
    groups,
  };

  let draft = templateDraft(groups);
  let source: Summary['source'] = 'template';
  if (groups.length > 0) {
    try {
      draft = checkDraft(await provider.summarize(input, AbortSignal.timeout(request.timeoutMs ?? 60_000)), input);
      source = 'llm';
    } catch (error) {
      request.log?.(`summary from ${provider.id} rejected, using template: ${(error as Error).message}`);
    }
  }

  return {
    ...base,
    source,
    provider: source === 'llm' ? provider.id : 'template',
    model: source === 'llm' ? provider.model : 'none',
    headline: draft.headline,
    fixes: attachNumbers(draft, groups, data),
  };
}
