import { z } from 'zod';
import { FAILURE_CATEGORIES } from '../../shared/taxonomy.js';
import type { FailureCategory } from '../../shared/types/insight.types.js';

/** Query parameters shared by the dashboard endpoints. */
export const filterQuery = z.object({
  range: z.enum(['24h', '7d', '30d']).default('7d'),
  agent: z.string().max(64).optional().transform((value) => value || null),
  category: z.enum(FAILURE_CATEGORIES as [FailureCategory, ...FailureCategory[]]).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
