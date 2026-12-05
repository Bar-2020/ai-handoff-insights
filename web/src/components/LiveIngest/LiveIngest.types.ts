import type { StatsResponse } from '../../api/types';

export interface LiveIngestProps {
  stats: StatsResponse | undefined;
  className?: string;
}
