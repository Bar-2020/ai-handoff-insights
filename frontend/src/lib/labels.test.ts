import { describe, expect, it } from 'vitest';
import { pbxLabel, providerLabel } from './labels';

describe('pbxLabel', () => {
  it('names known phone systems and shows others as stored', () => {
    expect(pbxLabel('freeswitch')).toBe('FreeSWITCH');
    // Rows saved by an older version can name a system this one dropped.
    expect(pbxLabel('asterisk')).toBe('asterisk');
  });
});

describe('providerLabel', () => {
  it('names the analysis providers and shows others as stored', () => {
    expect(providerLabel('mock')).toBe('Mock (offline rules)');
    expect(providerLabel('gemini')).toBe('Gemini');
    expect(providerLabel('claude')).toBe('claude');
  });
});
