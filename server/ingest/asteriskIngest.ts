import type { Ingest } from '../jobs/enqueue.js';
import { AmiClient } from './amiClient.js';
import { AsteriskCallTracker } from './asteriskEvents.js';
import type { AmiClientOptions } from './types.js';

/** Connects to Asterisk's manager port and stores every call it reports. */
export function startAsteriskIngest(options: AmiClientOptions, ingest: Ingest): AmiClient {
  const client = new AmiClient(options);
  const tracker = new AsteriskCallTracker();
  client.onEvent((event) => {
    const call = tracker.handle(event);
    if (!call) return;
    ingest.call(call).catch((error: Error) => options.log?.(`[ami] could not store ${call.callId}: ${error.message}`));
  });
  client.start();
  return client;
}
