import type {
  AnalysisResponse,
  CallDetail,
  CallsQuery,
  CallsResponse,
  Filters,
  InsightsResponse,
  JobsResponse,
  ProviderSettings,
  ReanalyzeResponse,
  RetryFailedResponse,
  StatsResponse,
  TimeRange,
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
  retryFailedJobs: () => request<RetryFailedResponse>('/api/jobs/retry-failed', post),
  retryJob: (callId: string) => request<{ retried: boolean }>(`/api/jobs/${encodeURIComponent(callId)}/retry`, post),
  refreshSummary: () => request<{ refreshed: boolean }>('/api/summary/refresh', post),
  provider: () => request<ProviderSettings>('/api/settings/provider'),
  setProvider: (id: string) =>
    request<ProviderSettings>('/api/settings/provider', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
  calls: ({ range, agent, category, provider, limit }: CallsQuery) =>
    request<CallsResponse>(`/api/calls?${query({ range, agent, category, provider, limit })}`),
  analysis: (range: TimeRange) => request<AnalysisResponse>(`/api/analysis?${query({ range })}`),
  reanalyze: (range: TimeRange) =>
    request<ReanalyzeResponse>('/api/analysis/reanalyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ range }),
    }),
  call: (callId: string) => request<CallDetail>(`/api/calls/${encodeURIComponent(callId)}`),
};
