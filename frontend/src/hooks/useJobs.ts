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
