// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Summary } from '../../api/types';
import { TopFixes } from './TopFixes';

afterEach(cleanup);

const summary: Summary = {
  range: '7d',
  agent: null,
  generatedAt: '2026-12-05T10:00:00Z',
  source: 'template',
  provider: 'mock',
  model: 'rules-v1',
  headline: 'Fiber prices cause the most avoidable handoffs.',
  fixes: [
    {
      category: 'missing_knowledge',
      topic: 'fiber_prices',
      title: 'Add fiber plan prices',
      action: 'Load the current price list into the knowledge base.',
      calls: 151,
      humanMinutes: 620,
      exampleQuote: 'I don\'t have the current prices for that plan.',
      exampleCallId: 'freeswitch:abc',
    },
  ],
};

describe('TopFixes', () => {
  it('shows each fix with its counted numbers and an example call', () => {
    const onOpenCall = vi.fn();
    render(<TopFixes summary={summary} now={Date.parse('2026-12-05T10:03:00Z')} onOpenCall={onOpenCall} />);
    expect(screen.getByText('Add fiber plan prices')).toBeTruthy();
    expect(screen.getByText('151 calls, 10 h of human time')).toBeTruthy();
    expect(screen.getByText(/Written from a template 3 min ago/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open call' }));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:abc');
  });

  it('says how the text is rewritten, with or without a summary yet', () => {
    const { rerender } = render(<TopFixes summary={summary} now={Date.parse('2026-12-05T10:03:00Z')} onOpenCall={() => {}} />);
    expect(screen.getByText(/rewritten every few minutes\. "Run summary now" at the top does it right away and does not analyze any calls again/)).toBeTruthy();
    rerender(<TopFixes summary={null} now={0} onOpenCall={() => {}} />);
    expect(screen.getByText(/"Run summary now" at the top/)).toBeTruthy();
  });

  it('explains an empty state', () => {
    render(<TopFixes summary={null} now={0} onOpenCall={() => {}} />);
    expect(screen.getByText(/first summary/)).toBeTruthy();
  });
});
