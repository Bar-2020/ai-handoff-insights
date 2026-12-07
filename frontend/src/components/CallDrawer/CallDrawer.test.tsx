// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallDetail, CallListItem } from '../../api/types';
import { CallDrawer } from './CallDrawer';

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

function row(overrides: Partial<CallListItem> = {}): CallListItem {
  return {
    callId: 'freeswitch:row',
    pbx: 'freeswitch',
    agentId: 'residential',
    startedAt: '2026-12-01T09:00:00Z',
    outcome: 'handoff_answered',
    language: 'en',
    category: 'missing_knowledge',
    topic: 'fiber_prices',
    evidenceQuote: "I don't have the current prices",
    provider: 'mock',
    model: 'rules-v1',
    analyzedAt: '2026-12-01T09:01:00Z',
    ...overrides,
  };
}

describe('CallDrawer', () => {
  it('shows the transcript right to left and marks where the AI failed', () => {
    render(<CallDrawer view={{ kind: 'call', detail, loading: false, error: null, canGoBack: false }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={noop} onProviderChange={noop} />);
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
    render(<CallDrawer view={{ kind: 'call', detail: english, loading: false, error: null, canGoBack: false }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={noop} onProviderChange={noop} />);
    expect(screen.getAllByRole('listitem')[2]!.querySelector('mark')?.textContent).toBe("I don't have  the NEW prices");
  });

  it('offers a retry for a call whose analysis failed', () => {
    const onRetry = vi.fn();
    const failed: CallDetail = { ...detail, insight: null, job: { ...detail.job!, status: 'failed', attempts: 3, error: 'timeout' } };
    render(<CallDrawer view={{ kind: 'call', detail: failed, loading: false, error: null, canGoBack: true }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={onRetry} onProviderChange={noop} />);
    expect(screen.getByText(/job failed, 3 attempts/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry analysis' }));
    expect(onRetry).toHaveBeenCalledWith('freeswitch:abc');
  });

  it('lists calls for a reason and closes on Escape', () => {
    const onClose = vi.fn();
    const onOpenCall = vi.fn();
    const calls = [row({ callId: 'freeswitch:b2', agentId: 'business', outcome: 'handoff_abandoned', category: 'missing_action', topic: 'billing_refund', evidenceQuote: 'אין לי אפשרות לבצע זיכויים' })];
    render(<CallDrawer view={{ kind: 'calls', category: 'missing_action', provider: null, calls, providers: [], loading: false }} onClose={onClose} onBack={noop} onOpenCall={onOpenCall} onRetry={noop} onProviderChange={noop} />);
    expect(screen.getByRole('dialog', { name: 'Calls: Missing action' })).toBeTruthy();
    fireEvent.click(screen.getByText('אין לי אפשרות לבצע זיכויים'));
    expect(onOpenCall).toHaveBeenCalledWith('freeswitch:b2');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('CallDrawer: which model analyzed a call', () => {
  const showList = (calls: CallListItem[], extra: { provider?: string | null; providers?: Array<{ provider: string; calls: number }>; onProviderChange?: (p: string | null) => void } = {}) =>
    render(
      <CallDrawer
        view={{ kind: 'calls', category: null, provider: extra.provider ?? null, calls, providers: extra.providers ?? [], loading: false }}
        onClose={noop}
        onBack={noop}
        onOpenCall={noop}
        onRetry={noop}
        onProviderChange={extra.onProviderChange ?? noop}
      />,
    );

  it('names the model on every analyzed call, so a new Gemini call stands out from the older rule-based ones', () => {
    showList([
      row({ callId: 'freeswitch:new', provider: 'gemini', model: 'gemini-3.5-flash' }),
      row({ callId: 'freeswitch:old', provider: 'mock', model: 'rules-v1' }),
    ]);
    const [fresh, old] = screen.getAllByRole('listitem');
    expect(within(fresh!).getByText('Gemini')).toBeTruthy();
    expect(fresh!.textContent).toContain('gemini-3.5-flash');
    expect(within(old!).getByText('Mock (offline rules)')).toBeTruthy();
    expect(old!.textContent).toContain('rules-v1');
  });

  it('shows no model for a call that has no analysis yet', () => {
    showList([row({ category: null, topic: null, evidenceQuote: null, provider: null, model: null, analyzedAt: null })]);
    expect(screen.getByText('Not analyzed yet')).toBeTruthy();
    expect(screen.queryByText('Gemini')).toBeNull();
    expect(screen.queryByText('Mock (offline rules)')).toBeNull();
  });

  it('filters the list by model, with the number of calls each model analyzed', () => {
    const onProviderChange = vi.fn();
    showList([row()], { providers: [{ provider: 'mock', calls: 1204 }, { provider: 'gemini', calls: 12 }], onProviderChange });
    const menu = screen.getByLabelText('Analyzed by') as HTMLSelectElement;
    expect([...menu.options].map((o) => o.textContent)).toEqual(['All models (1216)', 'Mock (offline rules) (1204)', 'Gemini (12)']);

    fireEvent.change(menu, { target: { value: 'gemini' } });
    expect(onProviderChange).toHaveBeenLastCalledWith('gemini');
    fireEvent.change(menu, { target: { value: '' } });
    expect(onProviderChange).toHaveBeenLastCalledWith(null);
  });

  it('keeps the chosen model in the menu after all its calls moved to another model', () => {
    showList([], { provider: 'mock', providers: [{ provider: 'gemini', calls: 12 }] });
    const menu = screen.getByLabelText('Analyzed by') as HTMLSelectElement;
    expect(menu.value).toBe('mock');
    expect([...menu.options].map((o) => o.textContent)).toContain('Mock (offline rules) (0)');
  });

  it('has no model menu when nothing has been analyzed', () => {
    showList([row({ provider: null, model: null, analyzedAt: null })]);
    expect(screen.queryByLabelText('Analyzed by')).toBeNull();
  });

  it('says which model analyzed the call when one call is open', () => {
    const gemini: CallDetail = { ...detail, insight: { ...detail.insight!, provider: 'gemini', model: 'gemini-3.5-flash' } };
    render(<CallDrawer view={{ kind: 'call', detail: gemini, loading: false, error: null, canGoBack: false }} onClose={noop} onBack={noop} onOpenCall={noop} onRetry={noop} onProviderChange={noop} />);
    const section = screen.getByRole('region', { name: 'Why the AI did not finish' });
    expect(within(section).getByText('Gemini')).toBeTruthy();
    expect(section.textContent).toContain('gemini-3.5-flash');
    expect(section.textContent).toContain('Confidence 90%');
  });
});
