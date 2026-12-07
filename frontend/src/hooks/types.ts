/** How often each panel polls. Polling pauses while the tab is hidden. */
export const POLL_MS = {
  insights: 120_000,
  live: 10_000,
  jobs: 10_000,
  /** While analysis jobs are running, so progress and the new results show up quickly. */
  analysisBusy: 5_000,
} as const;
