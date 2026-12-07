import { z } from 'zod';
import { FAILURE_CATEGORIES } from '../../shared/taxonomy.js';
import type { FailureCategory } from '../../shared/types/insight.types.js';

/** The time range every dashboard endpoint understands. */
export const rangeQuery = z.object({
  range: z.enum(['24h', '7d', '30d']).default('7d'),
});

/** Query parameters shared by the dashboard endpoints. */
export const filterQuery = rangeQuery.extend({
  agent: z.string().max(64).optional().transform((value) => value || null),
  category: z.enum(FAILURE_CATEGORIES as [FailureCategory, ...FailureCategory[]]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** The calls list can also be narrowed to the calls one provider analyzed. */
export const callsQuery = filterQuery.extend({
  provider: z.string().max(32).optional().transform((value) => value || null),
});
