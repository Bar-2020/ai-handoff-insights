import { useEffect, useRef } from 'react';
import { CATEGORY_LABELS, TOPIC_LABELS } from '../../../../shared/taxonomy';
import { formatDateTime, formatDuration, formatPercent } from '../../lib/format';
import { OUTCOME_LABELS, pbxLabel, providerLabel } from '../../lib/labels';
import { CATEGORY_COLOR } from '../../theme/palette';
import styles from './CallDrawer.module.css';
import type { CallDrawerProps, CallListProps, CallViewProps, ProviderFilterProps } from './CallDrawer.types.ts';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/** The server accepts a quote that matches ignoring case and runs of whitespace, so the highlight does too. */
function quotePattern(quote: string): RegExp {
  const words = quote.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(words.join('\\s+'), 'iu');
}

/** Marks the evidence quote inside the turn it came from, keeping the turn's own text. */
function withQuote(text: string, quote: string | undefined) {
  const match = quote?.trim() ? quotePattern(quote).exec(text) : null;
  if (!match) return text;
  const end = match.index + match[0].length;
  return (
    <>
      {text.slice(0, match.index)}
      <mark className={styles.mark}>{match[0]}</mark>
      {text.slice(end)}
    </>
  );
}

/** Which analysis model's calls to list. Keeps a provider on offer after its last call moved to another model. */
function ProviderFilter({ selected, providers, onChange }: ProviderFilterProps) {
  const options = providers.some((p) => p.provider === selected) || selected === null ? providers : [...providers, { provider: selected, calls: 0 }];
  const total = providers.reduce((sum, p) => sum + p.calls, 0);
  return (
    <label className={styles.filter}>
      <span>Analyzed by</span>
      <select value={selected ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">All models ({total})</option>
        {options.map((option) => (
          <option key={option.provider} value={option.provider}>
            {providerLabel(option.provider)} ({option.calls})
          </option>
        ))}
      </select>
    </label>
  );
}

function CallList({ calls, onOpenCall }: CallListProps) {
  if (calls.length === 0) return <p className={styles.muted}>No calls for this filter.</p>;
  return (
    <ul className={styles.calls}>
      {calls.map((call) => (
        <li key={call.callId}>
          <button type="button" className={styles.callRow} onClick={() => onOpenCall(call.callId)}>
            <span className={styles.callMeta}>
              {formatDateTime(call.startedAt)}, {pbxLabel(call.pbx)}, {call.agentId ?? 'unknown agent'}, {OUTCOME_LABELS[call.outcome]}
            </span>
            {call.category && (
              <span className={styles.callReason}>
                <span className={styles.swatch} style={{ background: CATEGORY_COLOR[call.category] }} aria-hidden="true" />
                {CATEGORY_LABELS[call.category]}
                {call.topic && `, ${TOPIC_LABELS[call.topic]}`}
              </span>
            )}
            {call.evidenceQuote ? (
              <span dir="auto" lang={call.language ?? undefined} className={styles.callQuote}>
                {call.evidenceQuote}
              </span>
            ) : (
              <span className={styles.muted}>Not analyzed yet</span>
            )}
            {call.provider && call.analyzedAt && (
              <span className={styles.analyzer}>
                <span className={styles.chip}>{providerLabel(call.provider)}</span> {call.model}, {formatDateTime(call.analyzedAt)}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function CallView({ detail, onRetry }: CallViewProps) {
  const { call, transcript, insight, job } = detail;
  const facts: Array<[string, string]> = [
    ['PBX', `${pbxLabel(call.pbx)}, ${call.nativeId}`],
    ['AI agent', transcript ? `${transcript.agentId} (${transcript.agentModel})` : (call.agentId ?? 'unknown')],
    ['Started', formatDateTime(call.startedAt)],
    ['Outcome', OUTCOME_LABELS[call.outcome]],
    ['Time with the AI', formatDuration(call.aiSec)],
    ['Queue wait', formatDuration(call.queueWaitSec)],
    ['Human agent talk', formatDuration(call.humanTalkSec)],
  ];

  return (
    <>
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {insight ? (
        <section className={styles.insight} aria-label="Why the AI did not finish">
          <p className={styles.reason}>
            <span className={styles.swatch} style={{ background: CATEGORY_COLOR[insight.category] }} aria-hidden="true" />
            <span>
              <strong>{CATEGORY_LABELS[insight.category]}</strong>, {TOPIC_LABELS[insight.topic]}
            </span>
            <span className={styles.badge}>{insight.handoffType === 'planned' ? 'Planned' : 'Avoidable'}</span>
          </p>
          {insight.detail && (
            <p>
              <span className={styles.label}>Specifically</span> {insight.detail}
            </p>
          )}
          <p>
            <span className={styles.label}>Root cause</span> {insight.rootCause}
          </p>
          <p>
            <span className={styles.label}>Suggested fix</span> {insight.suggestedFix}
          </p>
          <p className={styles.muted}>
            Analyzed by <span className={styles.chip}>{providerLabel(insight.provider)}</span> {insight.model}, {formatDateTime(insight.analyzedAt)}. Confidence {formatPercent(insight.confidence)}, failed at turn{' '}
            {insight.failureTurn}.
          </p>
        </section>
      ) : (
        <section className={styles.insight}>
          <p>
            Not analyzed{job ? `: job ${job.status}, ${job.attempts} attempts` : ''}.
            {job?.error && <span className={styles.error}> {job.error}</span>}
          </p>
          {job?.status === 'failed' && (
            <button type="button" className={styles.button} onClick={() => onRetry(call.callId)}>
              Retry analysis
            </button>
          )}
        </section>
      )}

      <h3 className={styles.heading}>Transcript</h3>
      {transcript ? (
        <ol className={styles.turns} lang={transcript.language}>
          {transcript.turns.map((turn) => {
            const failed = insight?.failureTurn === turn.index;
            return (
              <li key={turn.index} className={failed ? `${styles.turn} ${styles.failed}` : styles.turn} data-speaker={turn.speaker}>
                <span className={styles.who}>
                  {turn.speaker === 'bot' ? 'AI' : 'Caller'} {clock(turn.atSec)}
                  {failed && <span className={styles.failedTag}>where it failed</span>}
                </span>
                <span dir="auto" className={styles.text}>
                  {failed ? withQuote(turn.text, insight?.evidenceQuote) : turn.text}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.muted}>The transcript has not arrived.</p>
      )}

      <details className={styles.raw}>
        <summary>Raw call record (mod_json_cdr variables)</summary>
        <table>
          <tbody>
            {Object.entries(call.raw).map(([key, value]) => (
              <tr key={key}>
                <th>{key}</th>
                <td dir="auto">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

export function CallDrawer({ view, onClose, onBack, onOpenCall, onRetry, onProviderChange }: CallDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title =
    view.kind === 'calls'
      ? `Calls: ${view.category ? CATEGORY_LABELS[view.category] : 'all reasons'}`
      : (view.detail?.call.callId ?? 'Call');

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className={styles.top}>
          {view.kind === 'call' && view.canGoBack && (
            <button type="button" className={styles.button} onClick={onBack}>
              Back
            </button>
          )}
          <h2 className={styles.title}>{title}</h2>
          <button type="button" ref={closeRef} className={styles.button} onClick={onClose} aria-label="Close">
            Close
          </button>
        </header>
        <div className={styles.content}>
          {view.kind === 'calls' ? (
            <>
              {(view.providers.length > 0 || view.provider) && (
                <ProviderFilter selected={view.provider} providers={view.providers} onChange={onProviderChange} />
              )}
              {view.loading || !view.calls ? (
                <p className={styles.muted}>Loading calls...</p>
              ) : (
                <CallList calls={view.calls} onOpenCall={onOpenCall} />
              )}
            </>
          ) : view.error ? (
            <p role="alert">{view.error}</p>
          ) : view.loading || !view.detail ? (
            <p className={styles.muted}>Loading call...</p>
          ) : (
            <CallView detail={view.detail} onRetry={onRetry} />
          )}
        </div>
      </aside>
    </div>
  );
}
