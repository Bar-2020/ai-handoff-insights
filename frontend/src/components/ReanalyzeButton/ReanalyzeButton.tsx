import { formatCount } from '../../lib/format';
import { providerLabel, RANGE_LABELS } from '../../lib/labels';
import styles from './ReanalyzeButton.module.css';
import type { ReanalyzeButtonProps } from './ReanalyzeButton.types.ts';

/**
 * Switching the analysis model only changes how new calls are analyzed. This
 * offers to analyze the calls already on the dashboard again with the model
 * that is active now. Hidden when the active model analyzed all of them.
 */
export function ReanalyzeButton({ analysis, range, pending, error, onReanalyze }: ReanalyzeButtonProps) {
  if (!analysis || analysis.outdated === 0) return null;

  const { active, outdated, inLine } = analysis;
  const name = providerLabel(active.provider);
  const calls = `${formatCount(outdated)} ${outdated === 1 ? 'call' : 'calls'}`;
  const running = inLine > 0;

  const confirmAndRun = () => {
    const sendsOut = active.provider !== 'mock' ? ' Their masked transcripts are sent to the model.' : '';
    const question = `Analyze ${calls} from the ${RANGE_LABELS[range].toLowerCase()} again with ${name} (${active.model})?${sendsOut} Each earlier analysis is replaced only when the new one succeeds.`;
    if (window.confirm(question)) onReanalyze();
  };

  return (
    <span className={styles.wrap}>
      <button type="button" className={styles.button} disabled={running || pending} onClick={confirmAndRun}>
        {running ? `Analyzing, ${formatCount(inLine)} in line` : pending ? 'Queuing...' : `Re-analyze ${calls} with ${name}`}
      </button>
      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </span>
  );
}
