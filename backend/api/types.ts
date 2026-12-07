/** What the API needs from the summary scheduler. */
export interface SummaryControl {
  refreshAll(): Promise<boolean>;
  readonly nextRunAt: Date | null;
}
