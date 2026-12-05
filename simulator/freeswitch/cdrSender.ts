import { postWithRetry } from '../http.js';
import type { SimCall } from '../types.js';
import { buildFreeswitchCdr, encodeCdr } from './cdrBuilder.js';

export interface CdrSenderOptions {
  /** mod_json_cdr `url` setting. */
  url: string;
  /** mod_json_cdr `cred` setting is "user:password"; the app checks the password. */
  token: string;
  encoding: 'form' | 'json';
}

/** Does what mod_json_cdr does at hangup: POST the record, retry on failure. */
export async function sendCdr(call: SimCall, options: CdrSenderOptions): Promise<unknown> {
  const { body, contentType } = encodeCdr(buildFreeswitchCdr(call), options.encoding);
  return postWithRetry(options.url, {
    headers: {
      'Content-Type': contentType,
      Authorization: `Basic ${Buffer.from(`freeswitch:${options.token}`).toString('base64')}`,
    },
    body,
    retries: 3,
    delayMs: 2000,
  });
}
