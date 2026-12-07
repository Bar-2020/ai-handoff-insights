import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import type { CallsQuery } from '../api/types';

export function useCalls(query: CallsQuery, enabled: boolean) {
  return useQuery({
    queryKey: ['calls', query.range, query.agent, query.category, query.provider, query.limit],
    queryFn: () => api.calls(query),
    enabled,
  });
}

export function useCall(callId: string | null) {
  return useQuery({
    queryKey: ['call', callId],
    queryFn: () => api.call(callId!),
    enabled: callId !== null,
  });
}
