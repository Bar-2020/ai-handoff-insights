import { handoffTypeOf } from '../../shared/taxonomy.js';
import type { Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import { insightDraftSchema } from './schema.js';
import type { InsightMeta } from './types.js';

/** The provider answered, but the answer can't be trusted. The job will retry. */
export class InsightValidationError extends Error {
  override readonly name = 'InsightValidationError';
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

/** Models sometimes wrap a quote in quotation marks or add "..." around it. */
function cleanQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^["'“”«»]+|["'“”«»]+$/g, '')
    .replace(/^\.{3}|\.{3}$/g, '')
    .trim();
}

const MAX_DETAIL = 120;

/**
 * Same gap, same text: collapses spaces, drops a final period and a pair of
 * quotes around the whole phrase (not quotes inside it), starts with a capital
 * and cuts an over-long phrase at a word. An empty result is kept as "", so
 * the call is analyzed but left out of the gap lists.
 */
export function cleanDetail(detail: string): string {
  let text = detail.replace(/\s+/g, ' ').trim();
  const wrapped = text.match(/^["'“«](.*)["'”»]$/);
  if (wrapped && !/["'“”«»]/.test(wrapped[1]!)) text = wrapped[1]!.trim();
  text = text.replace(/[.\s]+$/, '');
  if (text.length > MAX_DETAIL) text = text.slice(0, text.lastIndexOf(' ', MAX_DETAIL) > 0 ? text.lastIndexOf(' ', MAX_DETAIL) : MAX_DETAIL);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Checks a provider answer against our rules and the transcript:
 * valid JSON shape, categories from our lists, and a quote that really
 * appears in the call. A quote found in a different turn fixes the turn
 * index; a quote found nowhere rejects the answer.
 */
export function validateInsight(raw: unknown, transcript: Transcript, meta: InsightMeta): CallInsight {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      throw new InsightValidationError('answer is not JSON');
    }
  }

  const parsed = insightDraftSchema.safeParse(value);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.') || 'answer'}: ${i.message}`).join('; ');
    throw new InsightValidationError(`answer does not match the schema: ${issues}`);
  }
  const draft = parsed.data;

  const quote = cleanQuote(draft.evidenceQuote);
  const needle = normalize(quote);
  if (!needle) throw new InsightValidationError('empty evidence quote');
  const claimed = transcript.turns.find((t) => t.index === draft.failureTurn);
  const turn =
    claimed && normalize(claimed.text).includes(needle)
      ? claimed
      : transcript.turns.find((t) => normalize(t.text).includes(needle));
  if (!turn) throw new InsightValidationError('evidence quote does not appear in the transcript');

  return {
    ...draft,
    evidenceQuote: quote,
    detail: cleanDetail(draft.detail),
    failureTurn: turn.index,
    handoffType: handoffTypeOf(draft.category),
    ...meta,
  };
}
