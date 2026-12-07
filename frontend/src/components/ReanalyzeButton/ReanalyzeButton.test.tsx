// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisResponse } from '../../api/types';
import { ReanalyzeButton } from './ReanalyzeButton';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const gemini = { provider: 'gemini', model: 'gemini-3.5-flash' };
const analysis = (overrides: Partial<AnalysisResponse> = {}): AnalysisResponse => ({
  range: '7d',
  active: gemini,
  models: [{ provider: 'mock', model: 'rules-v1', calls: 1204 }],
  outdated: 1204,
  inLine: 0,
  ...overrides,
});

const show = (data: AnalysisResponse | undefined, props: { pending?: boolean; error?: string | null; onReanalyze?: () => void } = {}) =>
  render(<ReanalyzeButton analysis={data} range="7d" pending={props.pending ?? false} error={props.error ?? null} onReanalyze={props.onReanalyze ?? (() => {})} />);

describe('ReanalyzeButton', () => {
  it('names the calls and the active model', () => {
    show(analysis());
    expect(screen.getByRole('button', { name: 'Re-analyze 1,204 calls with Gemini' })).toBeTruthy();
  });

  it('says "call" for one call', () => {
    show(analysis({ outdated: 1 }));
    expect(screen.getByRole('button', { name: 'Re-analyze 1 call with Gemini' })).toBeTruthy();
  });

  it('shows nothing before the numbers load or when the active model analyzed every call', () => {
    const { container, rerender } = show(undefined);
    expect(container.firstChild).toBeNull();
    rerender(<ReanalyzeButton analysis={analysis({ outdated: 0 })} range="7d" pending={false} error={null} onReanalyze={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('asks before it queues anything, and only queues when confirmed', () => {
    const onReanalyze = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    show(analysis(), { onReanalyze });
    fireEvent.click(screen.getByRole('button'));
    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0]![0]).toContain('1,204 calls from the last 7 days');
    expect(confirm.mock.calls[0]![0]).toContain('masked transcripts are sent to the model');
    expect(onReanalyze).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button'));
    expect(onReanalyze).toHaveBeenCalledOnce();
  });

  it('does not say transcripts leave when the offline rules run', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    show(analysis({ active: { provider: 'mock', model: 'rules-v1' } }));
    fireEvent.click(screen.getByRole('button'));
    expect(confirm.mock.calls[0]![0]).not.toContain('sent to the model');
  });

  it('shows progress while jobs run and cannot be clicked twice', () => {
    const onReanalyze = vi.fn();
    show(analysis({ inLine: 312 }), { onReanalyze });
    const button = screen.getByRole('button', { name: 'Analyzing, 312 in line' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onReanalyze).not.toHaveBeenCalled();
  });

  it('shows the queuing request and its error', () => {
    show(analysis(), { pending: true, error: '500 Internal Server Error' });
    expect((screen.getByRole('button', { name: 'Queuing...' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('500 Internal Server Error');
  });
});
