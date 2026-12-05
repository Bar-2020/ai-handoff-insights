import { describe, expect, it } from 'vitest';
import {
  CATEGORY_LABELS,
  FAILURE_CATEGORIES,
  TOPICS,
  TOPIC_LABELS,
  aiFinished,
  handoffTypeOf,
} from '../../shared/taxonomy.js';

describe('taxonomy', () => {
  it('labels every category and topic', () => {
    for (const category of FAILURE_CATEGORIES) expect(CATEGORY_LABELS[category]).toBeTruthy();
    for (const topic of TOPICS) expect(TOPIC_LABELS[topic]).toBeTruthy();
  });

  it('treats policy and caller requests as planned handoffs', () => {
    expect(handoffTypeOf('policy_required')).toBe('planned');
    expect(handoffTypeOf('customer_requested_human')).toBe('planned');
    expect(handoffTypeOf('missing_knowledge')).toBe('forced');
  });

  it('counts only resolved calls as finished by the AI', () => {
    expect(aiFinished('resolved')).toBe(true);
    expect(aiFinished('abandoned_ai')).toBe(false);
  });
});
