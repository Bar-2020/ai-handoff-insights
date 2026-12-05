import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { POLL_MS } from './types';

export function useLiveStats() {
  return useQuery({ queryKey: ['stats'], queryFn: api.stats, refetchInterval: POLL_MS.live });
}
