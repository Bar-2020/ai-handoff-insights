import type { TimeRange } from '../../shared/types/insight.types.js';
import type { Store } from '../store/types.js';
import { forAgent, windowFor, type PeriodData } from './aggregate.js';
import type { ProviderRegistry } from './providers/registry.js';
import { buildSummary } from './summary.js';

export const RANGES: readonly TimeRange[] = ['24h', '7d', '30d'];

export const summaryKey = (range: TimeRange, agent: string | null) => `${range}:${agent ?? 'all'}`;

export interface SchedulerDeps {
  store: Store;
  registry: ProviderRegistry;
  intervalMs: number;
  log?: (message: string) => void;
  now?: () => Date;
}

/**
 * Rewrites the fixes summaries on a fixed interval, for every range and for
 * each AI agent plus "all agents". With several app copies, a lock in the
 * store makes sure only one of them does it per round.
 */
export class SummaryScheduler {
  private timer: NodeJS.Timeout | null = null;
  private nextAt: Date | null = null;

  constructor(private readonly deps: SchedulerDeps) {}

  start(): void {
    void this.refreshAll();
    this.nextAt = new Date(Date.now() + this.deps.intervalMs);
    this.timer = setInterval(() => {
      this.nextAt = new Date(Date.now() + this.deps.intervalMs);
      void this.refreshAll();
    }, this.deps.intervalMs);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.nextAt = null;
  }

  /** When the next scheduled refresh runs, for the "next in" label. */
  get nextRunAt(): Date | null {
    return this.nextAt;
  }

  /** Returns false if another app copy is already refreshing. */
  async refreshAll(): Promise<boolean> {
    const done = await this.deps.store.withLock('summary-refresh', async () => {
      const now = this.deps.now?.() ?? new Date();
      const provider = await this.deps.registry.active();
      const agents = [null, ...Object.keys(await this.deps.store.agentModels())];
      for (const range of RANGES) {
        const window = windowFor(range, now);
        const all: PeriodData = {
          calls: await this.deps.store.callsBetween(window.from, window.to),
          insights: await this.deps.store.insightsBetween(window.from, window.to),
        };
        for (const agent of agents) {
          const key = summaryKey(range, agent);
          const summary = await buildSummary({
            range,
            agent,
            data: forAgent(all, agent),
            provider,
            previous: await this.deps.store.getSummary(key),
            now,
            log: this.deps.log,
          });
          await this.deps.store.saveSummary(key, summary);
        }
      }
      return true;
    }).catch((error: Error) => {
      this.deps.log?.(`summary refresh failed: ${error.message}`);
      return false;
    });
    return done === true;
  }
}
