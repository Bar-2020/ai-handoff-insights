import { FAILURE_CATEGORIES } from '../../../shared/taxonomy';
import type { FailureCategory } from '../../../shared/types/insight.types.ts';

/**
 * Each failure category keeps one color everywhere on the dashboard, in
 * taxonomy order (the order the palette was validated in). Colors follow
 * the category, never its rank, so a filter never repaints a reason.
 */
export const CATEGORY_COLOR = Object.fromEntries(
  FAILURE_CATEGORIES.map((category, index) => [category, `var(--series-${index + 1})`]),
) as Record<FailureCategory, string>;

/** The folded tail ("everything else") in segmented bars. */
export const FOLD_COLOR = 'var(--fold)';

/** Single-series charts (trend, live volume, meters). */
export const PRIMARY_COLOR = 'var(--series-1)';

/** Text inside a filled block: near-black on the light yellow slot, white elsewhere. */
export function inkOn(category: FailureCategory | 'fold'): string {
  return category === 'customer_requested_human' ? '#0b0b0b' : '#ffffff';
}
