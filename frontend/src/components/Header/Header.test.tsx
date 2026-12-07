// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderSwitcher } from '../ProviderSwitcher/ProviderSwitcher';
import { RefreshStatus } from '../RefreshStatus/RefreshStatus';
import { Header } from './Header';

afterEach(cleanup);

const agents = [
  { agentId: 'residential', agentModel: 'small-fast-v2', calls: 10, containmentRate: 0.2, forcedShare: 0.8, topCategory: null, topCategoryShare: 0 },
  { agentId: 'business', agentModel: 'large-reasoning-v1', calls: 5, containmentRate: 0.3, forcedShare: 0.6, topCategory: null, topCategoryShare: 0 },
];

describe('Header', () => {
  it('changes the range and the agent filter', () => {
    const onChange = vi.fn();
    render(<Header filters={{ range: '7d', agent: null }} onFiltersChange={onChange} agents={agents} onShowCalls={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Last 30 days' }));
    expect(onChange).toHaveBeenLastCalledWith({ range: '30d', agent: null });
    fireEvent.change(screen.getByLabelText('AI agent'), { target: { value: 'business' } });
    expect(onChange).toHaveBeenLastCalledWith({ range: '7d', agent: 'business' });
  });

  it('opens the list of all calls', () => {
    const onShowCalls = vi.fn();
    render(<Header filters={{ range: '7d', agent: null }} onFiltersChange={() => {}} agents={agents} onShowCalls={onShowCalls} />);
    fireEvent.click(screen.getByRole('button', { name: 'All calls' }));
    expect(onShowCalls).toHaveBeenCalledOnce();
  });
});

describe('ProviderSwitcher', () => {
  it('disables providers that have no key', () => {
    render(
      <ProviderSwitcher
        settings={{
          active: 'mock',
          options: [
            { id: 'mock', label: 'Mock (rules)', model: 'rules-v1', configured: true },
            { id: 'gemini', label: 'Gemini', model: 'gemini-3.5-flash', configured: false },
          ],
        }}
        onChange={() => {}}
        pending={false}
        error={null}
      />,
    );
    const gemini = screen.getByRole('option', { name: /Gemini/ }) as HTMLOptionElement;
    expect(gemini.disabled).toBe(true);
    expect(gemini.textContent).toContain('(no key)');
  });
});

describe('RefreshStatus', () => {
  it('shows when the data was updated and when it updates next', () => {
    render(
      <RefreshStatus updatedAt={0} intervalMs={120_000} fetching={false} onRefresh={() => {}} onRunSummary={() => {}} summaryRunning={false} now={62_000} />,
    );
    expect(screen.getByText('Loading...')).toBeTruthy();
    cleanup();
    render(
      <RefreshStatus updatedAt={1_000} intervalMs={120_000} fetching={false} onRefresh={() => {}} onRunSummary={() => {}} summaryRunning={false} now={62_000} />,
    );
    expect(screen.getByText('Updated 1 min ago, reloads in 0:59')).toBeTruthy();
  });
});
