import type { AnalysisResponse, TimeRange } from '../../api/types';

export interface ReanalyzeButtonProps {
  analysis: AnalysisResponse | undefined;
  /** The range the analysis numbers and the re-analysis cover. */
  range: TimeRange;
  /** The request to queue the calls is in flight. */
  pending: boolean;
  error: string | null;
  onReanalyze: () => void;
}
