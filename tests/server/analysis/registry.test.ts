import { describe, expect, it } from 'vitest';
import { MockProvider } from '../../../server/analysis/providers/mock.js';
import { ProviderRegistry } from '../../../server/analysis/providers/registry.js';
import type { InsightProvider } from '../../../server/analysis/providers/types.js';
import { MemoryStore } from '../../../server/store/memoryStore.js';

const unconfigured: InsightProvider = {
  id: 'gemini',
  label: 'Gemini',
  model: 'gemini-test',
  isConfigured: () => false,
  analyzeCall: async () => ({}),
  summarize: async () => ({}),
};

describe('ProviderRegistry', () => {
  it('starts with the default provider', async () => {
    const registry = new ProviderRegistry([new MockProvider()], new MemoryStore(), 'mock');
    expect((await registry.active()).id).toBe('mock');
  });

  it('falls back to mock when the default is unknown', async () => {
    const registry = new ProviderRegistry([new MockProvider()], new MemoryStore(), 'nope');
    expect(await registry.activeId()).toBe('mock');
  });

  it('skips a provider that has no key, so jobs do not fail on every call', async () => {
    expect(await new ProviderRegistry([new MockProvider(), unconfigured], new MemoryStore(), 'gemini').activeId()).toBe('mock');

    const store = new MemoryStore();
    await store.setSetting('provider', 'gemini'); // picked earlier, key removed since
    expect(await new ProviderRegistry([new MockProvider(), unconfigured], store, 'mock').activeId()).toBe('mock');
  });

  it('switches and remembers the choice in the store', async () => {
    const store = new MemoryStore();
    const configured = { ...unconfigured, isConfigured: () => true };
    await new ProviderRegistry([new MockProvider(), configured], store, 'mock').setActive('gemini');
    const fresh = new ProviderRegistry([new MockProvider(), configured], store, 'mock');
    expect(await fresh.activeId()).toBe('gemini');
  });

  it('refuses unknown or unconfigured providers', async () => {
    const registry = new ProviderRegistry([new MockProvider(), unconfigured], new MemoryStore(), 'mock');
    await expect(registry.setActive('gemini')).rejects.toThrow(/not configured/);
    await expect(registry.setActive('claude')).rejects.toThrow(/unknown/);
    expect(registry.options()).toContainEqual({ id: 'gemini', label: 'Gemini', model: 'gemini-test', configured: false });
  });
});
