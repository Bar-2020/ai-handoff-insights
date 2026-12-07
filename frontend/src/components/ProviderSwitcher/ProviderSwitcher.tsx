import styles from './ProviderSwitcher.module.css';
import type { ProviderSwitcherProps } from './ProviderSwitcher.types.ts';

/** Picks the model that analyzes new calls. Providers without a key are listed but disabled. */
export function ProviderSwitcher({ settings, onChange, pending, error }: ProviderSwitcherProps) {
  return (
    <label className={styles.field}>
      <span>Analysis model</span>
      <select
        value={settings?.active ?? ''}
        disabled={!settings || pending}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={error ? 'provider-error' : undefined}
      >
        {settings?.options.map((option) => (
          <option key={option.id} value={option.id} disabled={!option.configured}>
            {option.label}
            {option.model ? `, ${option.model}` : ''}
            {option.configured ? '' : ' (no key)'}
          </option>
        ))}
      </select>
      {error && (
        <span id="provider-error" role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </label>
  );
}
