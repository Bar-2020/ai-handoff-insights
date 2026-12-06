import { describe, expect, it } from 'vitest';
import { InsightValidationError, cleanDetail, validateInsight } from '../../../server/analysis/validate.js';
import { makeTranscript } from '../../helpers/factories.js';

const meta = { callId: 'freeswitch:a1b2c3', language: 'en' as const, provider: 'mock', model: 'rules-v1', analyzedAt: '2026-12-01T10:05:00.000Z' };
const transcript = makeTranscript();
const draft = {
  category: 'missing_knowledge',
  topic: 'fiber_prices',
  failureTurn: 2,
  evidenceQuote: "I don't have the current prices",
  detail: 'Price of the 1 Gbps fiber plan',
  rootCause: 'No price data.',
  suggestedFix: 'Add prices.',
  confidence: 0.9,
};

describe('validateInsight', () => {
  it('accepts a grounded answer and adds the handoff type', () => {
    const insight = validateInsight(draft, transcript, meta);
    expect(insight).toMatchObject({ category: 'missing_knowledge', failureTurn: 2, handoffType: 'forced', provider: 'mock' });
  });

  it('accepts a JSON string', () => {
    expect(validateInsight(JSON.stringify(draft), transcript, meta).failureTurn).toBe(2);
  });

  it('fixes the turn index when the quote is in another turn', () => {
    expect(validateInsight({ ...draft, failureTurn: 0 }, transcript, meta).failureTurn).toBe(2);
  });

  it('strips quotation marks and ignores spacing and case', () => {
    const insight = validateInsight({ ...draft, evidenceQuote: '"i don\'t  have the CURRENT prices"' }, transcript, meta);
    expect(insight.evidenceQuote).toBe("i don't  have the CURRENT prices");
  });

  it('rejects a quote that is not in the call', () => {
    expect(() => validateInsight({ ...draft, evidenceQuote: 'We are closed today.' }, transcript, meta)).toThrow(
      InsightValidationError,
    );
  });

  it('rejects unknown categories and broken JSON', () => {
    expect(() => validateInsight({ ...draft, category: 'wifi' }, transcript, meta)).toThrow(/schema/);
    expect(() => validateInsight('{not json', transcript, meta)).toThrow(/not JSON/);
  });

  it('cleans the detail so the same gap gets the same text', () => {
    expect(cleanDetail('  "price of the 1 Gbps  fiber plan." ')).toBe('Price of the 1 Gbps fiber plan');
    expect(validateInsight({ ...draft, detail: 'refund a duplicate charge.' }, transcript, meta).detail).toBe('Refund a duplicate charge');
  });

  it('keeps quotes inside a gap and never fails a call over the gap', () => {
    expect(cleanDetail('Repeated "restart the router"')).toBe('Repeated "restart the router"');
    expect(cleanDetail('"Check the power light" loop')).toBe('"Check the power light" loop');
    expect(validateInsight({ ...draft, detail: '"."' }, transcript, meta).detail).toBe('');
    const long = validateInsight({ ...draft, detail: 'word '.repeat(60) }, transcript, meta).detail;
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith('word')).toBe(true);
  });

  it('marks policy handoffs as planned', () => {
    expect(validateInsight({ ...draft, category: 'policy_required' }, transcript, meta).handoffType).toBe('planned');
  });
});
