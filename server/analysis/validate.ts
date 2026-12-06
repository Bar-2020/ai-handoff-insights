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

/** Same gap, same text: trims spaces, a final period and surrounding quotes, and starts with a capital. */
export function cleanDetail(detail: string): string {
  const text = cleanQuote(detail).replace(/\s+/g, ' ').replace(/\.+$/, '').trim();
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
