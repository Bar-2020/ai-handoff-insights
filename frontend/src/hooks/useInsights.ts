import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Filters } from '../api/types';
import { POLL_MS } from './types';

/** Aggregated reasons, KPIs and the summary. Keeps the last result on screen while a new filter loads. */
export function useInsights(filters: Filters) {
  return useQuery({
    queryKey: ['insights', filters.range, filters.agent],
    queryFn: () => api.insights(filters),
    refetchInterval: POLL_MS.insights,
    placeholderData: keepPreviousData,
  });
}

/** "Run now": rewrite the summary on the server, then reload the insights. */
export function useRefreshSummary() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.refreshSummary,
    onSettled: () => client.invalidateQueries({ queryKey: ['insights'] }),
  });
}
