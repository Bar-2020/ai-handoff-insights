import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { TimeRange } from '../api/types';
import { POLL_MS } from './types';

/** What the dashboard shows after analyses change: the numbers, the call lists and the job counts. */
const RELOAD_AFTER_ANALYSIS = ['insights', 'calls', 'call', 'jobs'] as const;

/**
 * Which models analyzed the calls of a range, and whether jobs are running.
 * Polls often while jobs run, and reloads the rest of the dashboard once they finish.
 */
export function useAnalysis(range: TimeRange) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['analysis', range],
    queryFn: () => api.analysis(range),
    refetchInterval: (current) => (current.state.data?.inLine ? POLL_MS.analysisBusy : POLL_MS.insights),
  });

  const inLine = query.data?.inLine ?? 0;
  const before = useRef(0);
  useEffect(() => {
    if (before.current > 0 && inLine === 0) {
      for (const key of RELOAD_AFTER_ANALYSIS) void client.invalidateQueries({ queryKey: [key] });
    }
    before.current = inLine;
  }, [inLine, client]);

  return query;
}

/** "Re-analyze": queue the range again with the active model. */
export function useReanalyze(range: TimeRange) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.reanalyze(range),
    onSettled: async () => {
      await Promise.all(['analysis', ...RELOAD_AFTER_ANALYSIS].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
}
