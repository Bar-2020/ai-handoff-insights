import type { ProviderOption } from '../../../shared/types/api.types.js';
import type { Config } from '../../config.js';
import type { SettingsStore } from '../../store/types.js';
import { GeminiProvider } from './gemini.js';
import { MockProvider } from './mock.js';
import { OpenAiCompatibleProvider } from './openaiCompatible.js';
import type { InsightProvider } from './types.js';

const SETTING_KEY = 'provider';

/** Adding a provider = one file implementing InsightProvider + one line here. */
export function buildProviders(config: Config): InsightProvider[] {
  return [new MockProvider(), new GeminiProvider(config.gemini), new OpenAiCompatibleProvider(config.openai)];
}

/**
 * Knows every provider and which one is active. The choice is saved in the
 * store, so all app and worker copies use the same one, and it survives restarts.
 */
export class ProviderRegistry {
  private readonly byId: Map<string, InsightProvider>;

  constructor(
    providers: InsightProvider[],
    private readonly settings: SettingsStore,
    private readonly defaultId: string,
  ) {
    this.byId = new Map(providers.map((p) => [p.id, p]));
  }

  options(): ProviderOption[] {
    return [...this.byId.values()].map((p) => ({ id: p.id, label: p.label, model: p.model, configured: p.isConfigured() }));
  }

  get(id: string): InsightProvider | undefined {
    return this.byId.get(id);
  }

  /** A provider that lost its key (or a default without one) is skipped, so jobs do not fail on every call. */
  async activeId(): Promise<string> {
    const usable = (id: string | null): id is string => Boolean(id && this.byId.get(id)?.isConfigured());
    const saved = await this.settings.getSetting(SETTING_KEY);
    if (usable(saved)) return saved;
    return usable(this.defaultId) ? this.defaultId : 'mock';
  }

  async active(): Promise<InsightProvider> {
    const provider = this.byId.get(await this.activeId());
    if (!provider) throw new Error('no provider available');
    return provider;
  }

  /** Throws if the provider is unknown or missing its key. */
  async setActive(id: string): Promise<void> {
    const provider = this.byId.get(id);
    if (!provider) throw new Error(`unknown provider "${id}"`);
    if (!provider.isConfigured()) throw new Error(`provider "${id}" is not configured`);
    await this.settings.setSetting(SETTING_KEY, id);
  }
}
