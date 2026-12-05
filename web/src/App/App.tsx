import { useState } from 'react';
import type { Filters } from '../api/types';
import { Header } from '../components/Header/Header';
import { ProviderSwitcher } from '../components/ProviderSwitcher/ProviderSwitcher';
import { RefreshStatus } from '../components/RefreshStatus/RefreshStatus';
import { useInsights, useRefreshSummary } from '../hooks/useInsights';
import { useNow } from '../hooks/useNow';
import { useProvider, useSetProvider } from '../hooks/useProvider';
import { POLL_MS } from '../hooks/types';
import styles from './App.module.css';

export function App() {
  const [filters, setFilters] = useState<Filters>({ range: '7d', agent: null });
  const now = useNow();
  const insights = useInsights(filters);
  const runSummary = useRefreshSummary();
  const provider = useProvider();
  const setProvider = useSetProvider();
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
        {data && <p>{data.analyzedCalls} calls analyzed.</p>}
      </main>
    </div>
  );
}
