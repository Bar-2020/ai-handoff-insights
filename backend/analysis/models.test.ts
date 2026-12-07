import { describe, expect, it } from 'vitest';
import { tallyModels, writtenBy } from './models.js';

describe('tallyModels', () => {
  it('counts calls per provider and model, biggest first', () => {
    const insights = [
      { provider: 'mock', model: 'rules-v1' },
      { provider: 'gemini', model: 'gemini-a' },
      { provider: 'mock', model: 'rules-v1' },
      { provider: 'gemini', model: 'gemini-b' },
    ];
    expect(tallyModels(insights)).toEqual([
      { provider: 'mock', model: 'rules-v1', calls: 2 },
      { provider: 'gemini', model: 'gemini-a', calls: 1 },
      { provider: 'gemini', model: 'gemini-b', calls: 1 },
    ]);
  });

  it('returns nothing for no insights', () => {
    expect(tallyModels([])).toEqual([]);
  });
});

describe('writtenBy', () => {
  const gemini = { id: 'gemini' as const, model: 'a' };

  it('needs both the provider and the model to match', () => {
    expect(writtenBy({ provider: 'gemini', model: 'a' }, gemini)).toBe(true);
    expect(writtenBy({ provider: 'gemini', model: 'b' }, gemini)).toBe(false);
    expect(writtenBy({ provider: 'mock', model: 'a' }, gemini)).toBe(false);
  });
});
