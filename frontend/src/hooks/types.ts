/** How often each panel polls. Polling pauses while the tab is hidden. */
export const POLL_MS = {
  insights: 120_000,
  live: 10_000,
  jobs: 10_000,
} as const;
