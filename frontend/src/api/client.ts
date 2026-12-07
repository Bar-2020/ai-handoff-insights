import type {
  CallDetail,
  CallsQuery,
  CallsResponse,
  Filters,
  InsightsResponse,
  JobsResponse,
  ProviderSettings,
  StatsResponse,
} from './types';
import { ApiError } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, body?.error ?? `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

function query(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined) search.set(key, String(value));
  return search.toString();
}

const post = { method: 'POST' };

export const api = {
  insights: ({ range, agent }: Filters) => request<InsightsResponse>(`/api/insights?${query({ range, agent })}`),
  stats: () => request<StatsResponse>('/api/stats'),
  jobs: () => request<JobsResponse>('/api/jobs'),
  retryJob: (callId: string) => request<{ retried: boolean }>(`/api/jobs/${encodeURIComponent(callId)}/retry`, post),
  refreshSummary: () => request<{ refreshed: boolean }>('/api/summary/refresh', post),
  provider: () => request<ProviderSettings>('/api/settings/provider'),
  setProvider: (id: string) =>
    request<ProviderSettings>('/api/settings/provider', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
  calls: ({ range, agent, category, limit }: CallsQuery) =>
    request<CallsResponse>(`/api/calls?${query({ range, agent, category, limit })}`),
  call: (callId: string) => request<CallDetail>(`/api/calls/${encodeURIComponent(callId)}`),
};
