// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallDetail } from '../../web/src/api/types';
import { CallDrawer } from '../../web/src/components/CallDrawer/CallDrawer';

afterEach(cleanup);

const detail: CallDetail = {
  call: {
    callId: 'freeswitch:abc',
    pbx: 'freeswitch',
    nativeId: 'abc',
    startedAt: '2026-12-01T10:00:00Z',
    endedAt: '2026-12-01T10:06:00Z',
    outcome: 'handoff_answered',
    aiSec: 50,
    queueWaitSec: 40,
    humanTalkSec: 270,
    agentId: 'residential',
    raw: { cc_queue: 'support@default', ai_outcome: 'handoff' },
  },
  transcript: {
    callId: 'freeswitch:abc',
    pbx: 'freeswitch',
    nativeId: 'abc',
    language: 'he',
    agentId: 'residential',
    agentModel: 'small-fast-v2',
    botVersion: 'netline-bot-2026.11',
    turns: [
      { index: 0, speaker: 'bot', text: 'שלום, הגעתם לנטליין.', atSec: 0 },
      { index: 1, speaker: 'caller', text: 'כמה עולה סיב של 1000 מגה?', atSec: 4 },
      { index: 2, speaker: 'bot', text: 'מצטערת, אין לי את המחירים העדכניים. אני מעבירה אותך לנציג.', atSec: 9 },
    ],
  },
  insight: {
    callId: 'freeswitch:abc',
    category: 'missing_knowledge',
    topic: 'fiber_prices',
    failureTurn: 2,
    evidenceQuote: 'אין לי את המחירים העדכניים',
    detail: 'Price of the 1 Gbps fiber plan',
    rootCause: 'The price list for fiber plans is not in the knowledge base.',
    suggestedFix: 'Add the current fiber prices to the knowledge base.',
    confidence: 0.9,
    language: 'he',
    handoffType: 'forced',
    provider: 'mock',
    model: 'rules-v1',
    analyzedAt: '2026-12-01T10:07:00Z',
  },
  job: { callId: 'freeswitch:abc', status: 'done', attempts: 1, error: null, updatedAt: '2026-12-01T10:07:00Z' },
};

const noop = () => {};

describe('CallDrawer', () => {
  it('shows the transcript right to left and marks where the AI failed', () => {
    render(<CallDrawer view={{ kind: 'call', detail, loading: false, error: null, canGoBack: false }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={noop} />);
    const turns = screen.getAllByRole('listitem');
    expect(turns).toHaveLength(3);
    expect(within(turns[2]!).getByText('where it failed')).toBeTruthy();
    const mark = turns[2]!.querySelector('mark');
    expect(mark?.textContent).toBe('אין לי את המחירים העדכניים');
    expect(turns[1]!.querySelector('[dir="auto"]')).not.toBeNull();
    expect(screen.getByText('Missing knowledge')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('marks a quote that differs from the turn only in case and spacing', () => {
    const turns = [...detail.transcript!.turns];
    turns[2] = { ...turns[2]!, text: "Sorry, I don't have  the NEW prices. Transferring you." };
    const insight = { ...detail.insight!, evidenceQuote: "i don't have the new prices" };
    const english = { ...detail, transcript: { ...detail.transcript!, turns }, insight };
    render(<CallDrawer view={{ kind: 'call', detail: english, loading: false, error: null, canGoBack: false }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={noop} />);
    expect(screen.getAllByRole('listitem')[2]!.querySelector('mark')?.textContent).toBe("I don't have  the NEW prices");
  });

  it('offers a retry for a call whose analysis failed', () => {
    const onRetry = vi.fn();
    const failed: CallDetail = { ...detail, insight: null, job: { ...detail.job!, status: 'failed', attempts: 3, error: 'timeout' } };
    render(<CallDrawer view={{ kind: 'call', detail: failed, loading: false, error: null, canGoBack: true }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={onRetry} />);
    expect(screen.getByText(/job failed, 3 attempts/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry analysis' }));
    expect(onRetry).toHaveBeenCalledWith('freeswitch:abc');
  });

  it('lists calls for a reason and closes on Escape', () => {
    const onClose = vi.fn();
    const onOpenCall = vi.fn();
    const calls = [
      { callId: 'freeswitch:b2', pbx: 'freeswitch' as const, agentId: 'business', startedAt: '2026-12-01T09:00:00Z', outcome: 'handoff_abandoned' as const, language: 'he' as const, category: 'missing_action' as const, topic: 'billing_refund' as const, evidenceQuote: 'אין לי אפשרות לבצע זיכויים' },
    ];
    render(<CallDrawer view={{ kind: 'calls', category: 'missing_action', calls, loading: false }} onClose={onClose} onBack={noop} onOpenCall={onOpenCall} onRetry={noop} />);
    expect(screen.getByRole('dialog', { name: 'Calls: Missing action' })).toBeTruthy();
    fireEvent.click(screen.getByText('אין לי אפשרות לבצע זיכויים'));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:b2');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
