import type { Config } from './config.js';
import type { Store } from './store/types.js';

/** Everything the HTTP app needs, passed in so tests can swap parts. */
export interface AppDeps {
  config: Config;
  store: Store;
}
