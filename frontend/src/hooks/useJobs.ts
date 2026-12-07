import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { POLL_MS } from './types';

export function useJobs() {
  return useQuery({ queryKey: ['jobs'], queryFn: api.jobs, refetchInterval: POLL_MS.jobs });
}

export function useRetryJob() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.retryJob,
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: ['jobs'] });
      await client.invalidateQueries({ queryKey: ['call'] });
    },
  });
}

/** "Re-analyze all failed": every failed job goes back in line. The analysis numbers start polling fast while they run. */
export function useRetryFailedJobs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.retryFailedJobs,
    onSettled: async () => {
      await Promise.all(['jobs', 'call', 'analysis'].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
}
