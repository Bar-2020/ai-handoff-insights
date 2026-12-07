import { z } from 'zod';
import { FAILURE_CATEGORIES, TOPICS } from '../../shared/taxonomy.js';
import type { FailureCategory, Topic } from '../../shared/types/insight.types.js';

const category = z.enum(FAILURE_CATEGORIES as [FailureCategory, ...FailureCategory[]]);
const topic = z.enum(TOPICS as [Topic, ...Topic[]]);

/** The JSON a provider must return for one call. */
export const insightDraftSchema = z.strictObject({
  category,
  topic,
  failureTurn: z.number().int().min(0),
  evidenceQuote: z.string().min(1).max(400),
  // Loose on purpose: an over-long or odd gap phrase is cleaned, not a reason to fail the call.
  detail: z.string().max(1000),
  rootCause: z.string().min(1).max(400),
  suggestedFix: z.string().min(1).max(400),
  confidence: z.number().min(0).max(1),
});

/** The JSON a provider must return for the fixes summary. */
export const summaryDraftSchema = z.strictObject({
  headline: z.string().min(1).max(400),
  fixes: z
    .array(
      z.strictObject({
        category,
        topic,
        title: z.string().min(1).max(160),
        action: z.string().min(1).max(500),
      }),
    )
    .max(5),
});

const UNSUPPORTED = new Set(['$schema', 'minLength', 'maxLength', 'minimum', 'maximum', 'maxItems', 'minItems']);

function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSUPPORTED.has(key))
      .map(([key, value]) => [key, strip(value)]),
  );
}

/**
 * JSON Schema for the provider's structured output. Length and range limits
 * are left out because some providers reject them; zod enforces them after.
 */
export function providerSchema(schema: z.ZodType): Record<string, unknown> {
  return strip(z.toJSONSchema(schema)) as Record<string, unknown>;
}
