import { useState } from 'react';
import type { Filters } from '../api/types';
import { useInsights } from '../hooks/useInsights';
import styles from './App.module.css';

export function App() {
  const [filters] = useState<Filters>({ range: '7d', agent: null });
  const insights = useInsights(filters);

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1 className={styles.title}>AI Handoff Insights</h1>
      </header>
      <main className={styles.main}>
        {insights.isError && <p role="alert">Could not load insights: {insights.error.message}</p>}
        {insights.data && <p>{insights.data.analyzedCalls} calls analyzed.</p>}
      </main>
    </div>
  );
}
