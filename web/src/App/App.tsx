import { useState } from 'react';
import type { FailureCategory, Filters } from '../api/types';
import { ContainmentTrend } from '../components/ContainmentTrend/ContainmentTrend';
import { Header } from '../components/Header/Header';
import { JobStatus } from '../components/JobStatus/JobStatus';
import { KpiTiles } from '../components/KpiTiles/KpiTiles';
import { LiveIngest } from '../components/LiveIngest/LiveIngest';
import { ProviderSwitcher } from '../components/ProviderSwitcher/ProviderSwitcher';
import { ReasonsLeaderboard } from '../components/ReasonsLeaderboard/ReasonsLeaderboard';
import { RefreshStatus } from '../components/RefreshStatus/RefreshStatus';
import { ShareBar } from '../components/ShareBar/ShareBar';
import { useInsights, useRefreshSummary } from '../hooks/useInsights';
import { useJobs, useRetryJob } from '../hooks/useJobs';
import { useLiveStats } from '../hooks/useLiveStats';
import { useNow } from '../hooks/useNow';
import { useProvider, useSetProvider } from '../hooks/useProvider';
import { POLL_MS } from '../hooks/types';
import styles from './App.module.css';

export function App() {
  const [filters, setFilters] = useState<Filters>({ range: '7d', agent: null });
  const [expanded, setExpanded] = useState<FailureCategory | null>(null);
  const now = useNow();
  const insights = useInsights(filters);
  const runSummary = useRefreshSummary();
  const provider = useProvider();
  const setProvider = useSetProvider();
  const stats = useLiveStats();
  const jobs = useJobs();
  const retry = useRetryJob();
  const data = insights.data;

  return (
    <div className={styles.page}>
      <Header filters={filters} onFiltersChange={setFilters} agents={data?.agents ?? []}>
        <ProviderSwitcher
          settings={provider.data}
          onChange={(id) => setProvider.mutate(id)}
          pending={setProvider.isPending}
          error={setProvider.error?.message ?? null}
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
          <div className={insights.isPlaceholderData ? styles.stale : undefined}>
            <KpiTiles
              kpis={data.kpis}
              previous={data.previousKpis}
              range={data.range}
              failedCalls={data.failedCalls}
              analyzedCalls={data.analyzedCalls}
            />
          </div>
        )}
        {data && (
          <div className={styles.grid}>
            <ReasonsLeaderboard
              reasons={data.reasons}
              analyzedCalls={data.analyzedCalls}
              expanded={expanded}
              onToggle={(category) => setExpanded((current) => (current === category ? null : category))}
              onShowCalls={() => {}}
              onOpenCall={() => {}}
              stale={insights.isPlaceholderData}
              className={styles.wide}
            />
            <div className={`${styles.narrow} ${styles.stack}`}>
              <ShareBar reasons={data.reasons} stale={insights.isPlaceholderData} />
              <ContainmentTrend trend={data.trend} range={data.range} stale={insights.isPlaceholderData} />
            </div>
          </div>
        )}
        <div className={styles.grid}>
          <LiveIngest stats={stats.data} className={styles.wide} />
          <JobStatus
            jobs={jobs.data}
            onRetry={(callId) => retry.mutate(callId)}
            retrying={retry.isPending ? (retry.variables ?? null) : null}
            onOpenCall={() => {}}
            className={styles.narrow}
          />
        </div>
      </main>
    </div>
  );
}
