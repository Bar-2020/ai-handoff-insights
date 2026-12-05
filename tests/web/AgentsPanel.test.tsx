// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgentRow } from '../../web/src/api/types';
import { AgentsPanel } from '../../web/src/components/AgentsPanel/AgentsPanel';

afterEach(cleanup);

const agents: AgentRow[] = [
  { agentId: 'residential', agentModel: 'small-fast-v2', calls: 600, containmentRate: 0.2, forcedShare: 0.9, topCategory: 'misunderstanding', topCategoryShare: 0.31 },
  { agentId: 'business', agentModel: 'large-reasoning-v1', calls: 250, containmentRate: 0.3, forcedShare: 0.7, topCategory: 'missing_action', topCategoryShare: 0.35 },
];

describe('AgentsPanel', () => {
  it('compares agents and where each fails most', () => {
    render(<AgentsPanel agents={agents} selected={null} onSelect={() => {}} />);
    expect(screen.getByRole('meter', { name: 'residential containment' }).getAttribute('aria-valuenow')).toBe('20');
    expect(screen.getByText('Fails most on misunderstood the caller (31%)')).toBeTruthy();
    expect(screen.getByText('Fails most on missing action (35%)')).toBeTruthy();
  });

  it('filters by an agent and clears the filter on a second click', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<AgentsPanel agents={agents} selected={null} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /business/ }));
    expect(onSelect).toHaveBeenLastCalledWith('business');
    rerender(<AgentsPanel agents={agents} selected="business" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /business/, pressed: true }));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });
});
