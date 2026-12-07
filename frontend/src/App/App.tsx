import { useCallback, useState } from 'react';
import type { FailureCategory, Filters } from '../api/types';
import { AgentsPanel } from '../components/AgentsPanel/AgentsPanel';
import { CallDrawer } from '../components/CallDrawer/CallDrawer';
import type { CallDrawerView } from '../components/CallDrawer/CallDrawer.types.ts';
import { ContainmentTrend } from '../components/ContainmentTrend/ContainmentTrend';
import { Header } from '../components/Header/Header';
import { JobStatus } from '../components/JobStatus/JobStatus';
import { KpiTiles } from '../components/KpiTiles/KpiTiles';
import { LiveIngest } from '../components/LiveIngest/LiveIngest';
import { ProviderSwitcher } from '../components/ProviderSwitcher/ProviderSwitcher';
import { ReanalyzeButton } from '../components/ReanalyzeButton/ReanalyzeButton';
import { ReasonsLeaderboard } from '../components/ReasonsLeaderboard/ReasonsLeaderboard';
import { RefreshStatus } from '../components/RefreshStatus/RefreshStatus';
import { ShareBar } from '../components/ShareBar/ShareBar';
import { TopFixes } from '../components/TopFixes/TopFixes';
import { POLL_MS } from '../hooks/types';
import { useAnalysis, useReanalyze } from '../hooks/useAnalysis';
import { useCall, useCalls } from '../hooks/useCalls';
import { useInsights, useRefreshSummary } from '../hooks/useInsights';
import { useJobs, useRetryFailedJobs, useRetryJob } from '../hooks/useJobs';
import { useLiveStats } from '../hooks/useLiveStats';
import { useNow } from '../hooks/useNow';
import { useProvider, useSetProvider } from '../hooks/useProvider';
import styles from './App.module.css';
import type { DrawerState } from './App.types.ts';

export function App() {
  const [filters, setFilters] = useState<Filters>({ range: '7d', agent: null });
  const [expanded, setExpanded] = useState<FailureCategory | null>(null);
  const [drawer, setDrawer] = useState<DrawerState>({ kind: 'closed' });
  const now = useNow();

  const insights = useInsights(filters);
  const runSummary = useRefreshSummary();
  const provider = useProvider();
  const setProvider = useSetProvider();
  const analysis = useAnalysis(filters.range);
  const reanalyze = useReanalyze(filters.range);
  const stats = useLiveStats();
  const jobs = useJobs();
  const retry = useRetryJob();
  const retryAll = useRetryFailedJobs();
  const calls = useCalls(
    {
      ...filters,
      category: drawer.kind === 'calls' ? drawer.category : null,
      provider: drawer.kind === 'calls' ? drawer.provider : null,
      limit: 100,
    },
    drawer.kind === 'calls',
  );
  const call = useCall(drawer.kind === 'call' ? drawer.callId : null);

  const data = insights.data;
  const stale = insights.isPlaceholderData;

  const showCalls = (category: FailureCategory | null, provider: string | null = null) => setDrawer({ kind: 'calls', category, provider });
  const openCall = (callId: string) =>
    setDrawer((current) => ({
      kind: 'call',
      callId,
      from: current.kind === 'calls' ? { category: current.category, provider: current.provider } : null,
    }));
  const closeDrawer = useCallback(() => setDrawer({ kind: 'closed' }), []);

  let drawerView: CallDrawerView | null = null;
  if (drawer.kind === 'calls') {
    drawerView = {
      kind: 'calls',
      category: drawer.category,
      provider: drawer.provider,
      calls: calls.data?.calls,
      providers: calls.data?.providers ?? [],
      loading: calls.isLoading,
    };
  } else if (drawer.kind === 'call') {
    drawerView = {
      kind: 'call',
      detail: call.data,
      loading: call.isLoading,
      error: call.error?.message ?? null,
      canGoBack: drawer.from !== null,
    };
  }

  return (
    <div className={styles.page}>
      <Header filters={filters} onFiltersChange={setFilters} agents={data?.agents ?? []} onShowCalls={() => showCalls(null)}>
        <ProviderSwitcher
          settings={provider.data}
          onChange={(id) => setProvider.mutate(id)}
          pending={setProvider.isPending}
          error={setProvider.error?.message ?? null}
        />
        <ReanalyzeButton
          analysis={analysis.data}
          range={filters.range}
          pending={reanalyze.isPending}
          error={reanalyze.error?.message ?? null}
          onReanalyze={() => reanalyze.mutate()}
        />
        <RefreshStatus
          updatedAt={insights.dataUpdatedAt}
          intervalMs={POLL_MS.insights}
          fetching={insights.isFetching}
          onRefresh={() => void insights.refetch()}
          onRunSummary={() => runSummary.mutate()}
          summaryRunning={runSummary.isPending}
          now={now}
        />
      </Header>

      <main className={styles.main}>
        {insights.isError && <p role="alert">Could not load insights: {insights.error.message}</p>}
        {data && (
          <div className={stale ? styles.stale : undefined}>
            <KpiTiles
              kpis={data.kpis}
              previous={data.previousKpis}
              range={data.range}
              failedCalls={data.failedCalls}
              analyzedCalls={data.analyzedCalls}
            />
          </div>
        )}
        {/* Two independent columns: a short box never leaves a hole beside a tall one.
            The fixes list is the tallest box, so the left column holds only it and the leaderboard. */}
        <div className={styles.columns}>
          <div className={styles.column}>
            {data && (
              <>
                <ReasonsLeaderboard
                  reasons={data.reasons}
                  analyzedCalls={data.analyzedCalls}
                  expanded={expanded}
                  onToggle={(category) => setExpanded((current) => (current === category ? null : category))}
                  onShowCalls={showCalls}
                  onOpenCall={openCall}
                  stale={stale}
                />
                <TopFixes summary={data.summary} now={now} onOpenCall={openCall} stale={stale} />
              </>
            )}
          </div>
          <div className={styles.column}>
            {data && (
              <>
                <ShareBar reasons={data.reasons} stale={stale} />
                <ContainmentTrend trend={data.trend} range={data.range} stale={stale} />
                <AgentsPanel
                  agents={data.agents}
                  selected={filters.agent}
                  onSelect={(agent) => setFilters({ ...filters, agent })}
                  stale={stale}
                />
              </>
            )}
            <LiveIngest stats={stats.data} />
            <JobStatus
              jobs={jobs.data}
              onRetry={(callId) => retry.mutate(callId)}
              retrying={retry.isPending ? (retry.variables ?? null) : null}
              onRetryAll={() => retryAll.mutate()}
              retryingAll={retryAll.isPending}
              retryAllError={retryAll.error?.message ?? null}
              onOpenCall={openCall}
            />
          </div>
        </div>
      </main>

      {drawerView && drawer.kind !== 'closed' && (
        <CallDrawer
          view={drawerView}
          onClose={closeDrawer}
          onBack={() => drawer.kind === 'call' && drawer.from && showCalls(drawer.from.category, drawer.from.provider)}
          onProviderChange={(provider) => drawer.kind === 'calls' && showCalls(drawer.category, provider)}
          onOpenCall={openCall}
          onRetry={(callId) => retry.mutate(callId)}
        />
      )}
    </div>
  );
}
