export interface PostOptions {
  headers: Record<string, string>;
  body: string;
  /** Extra attempts after the first, like mod_json_cdr's `retries` setting. */
  retries?: number;
  delayMs?: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** POST with simple retries. Returns the parsed JSON response, or throws after the last attempt. */
export async function postWithRetry(url: string, options: PostOptions): Promise<unknown> {
  const attempts = 1 + (options.retries ?? 3);
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, { method: 'POST', headers: options.headers, body: options.body });
      if (res.ok) return await res.json();
      lastError = new Error(`HTTP ${res.status}: ${await res.text()}`);
      if (res.status >= 400 && res.status < 500) break; // the request itself is wrong; retrying will not help
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) await sleep(options.delayMs ?? 1000);
  }
  throw lastError;
}
