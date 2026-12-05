import { createRng } from '../shared/scenarios/random.js';
import { sendTranscript } from './aiBot.js';
import { buildAmiEvents } from './asterisk/amiEvents.js';
import { AmiServer } from './asterisk/amiServer.js';
import { backfillStartTimes, createSimCall, endingAt, weightsAt } from './callModel.js';
import { sendCdr } from './freeswitch/cdrSender.js';
import { readOptions } from './options.js';
import type { SimCall } from './types.js';

const options = readOptions(process.argv.slice(2), process.env);
const rng = createRng(options.seed);
const log = (message: string) => console.log(`[${options.pbx}-sim] ${message}`);
const nowSec = () => Math.floor(Date.now() / 1000);
const transcriptOptions = { url: `${options.ingestUrl}/ingest/transcripts`, token: options.ingestToken };

let sent = 0;
let failed = 0;

async function waitForApp(): Promise<void> {
  for (;;) {
    try {
      const res = await fetch(`${options.ingestUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    log(`waiting for app at ${options.ingestUrl}`);
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

/** Runs tasks with a small concurrency limit, so a backfill does not flood the app. */
async function inBatches<T>(items: T[], size: number, task: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(task));
}

function pastCalls(): SimCall[] {
  if (options.backfillDays <= 0) return [];
  const now = nowSec();
  return backfillStartTimes(rng, now, options.backfillDays, options.backfillPerDay).map((startedAt) =>
    createSimCall({ pbx: options.pbx, rng, startedAt, weightOf: weightsAt(startedAt, now) }),
  );
}

function liveCall(): SimCall {
  const now = nowSec();
  return endingAt(createSimCall({ pbx: options.pbx, rng, startedAt: now, weightOf: weightsAt(now, now) }), now);
}

async function report(call: SimCall, deliverRecord: (call: SimCall) => Promise<unknown>): Promise<void> {
  try {
    // The AI agent posts its transcript when its part ends, before the PBX writes the call record.
    await sendTranscript(call, transcriptOptions);
    await deliverRecord(call);
    sent += 1;
  } catch (error) {
    failed += 1;
    log(`could not deliver ${call.nativeId}: ${(error as Error).message}`);
  }
}

async function runFreeswitch(): Promise<void> {
  const cdr = { url: `${options.ingestUrl}/ingest/freeswitch/cdr`, token: options.ingestToken, encoding: options.cdrEncoding };
  const deliver = (call: SimCall) => sendCdr(call, cdr);
  await waitForApp();
  const backlog = pastCalls();
  if (backlog.length) log(`backfilling ${backlog.length} calls over ${options.backfillDays} days`);
  await inBatches(backlog, 10, (call) => report(call, deliver));
  log(`backfill done (${sent} sent, ${failed} failed). Live: ${options.callsPerMinute} calls/min`);
  // --rate=0 means no live calls; 60_000 / 0 would make setInterval fire every 1 ms.
  if (options.callsPerMinute > 0) setInterval(() => void report(liveCall(), deliver), 60_000 / options.callsPerMinute);
}

async function runAsterisk(): Promise<void> {
  let backlog: SimCall[] | null = pastCalls();
  const server = new AmiServer({
    username: options.amiUsername,
    secret: options.amiSecret,
    log,
    // Real AMI has no history. The simulator replays its backfill once, to the first client that logs in.
    onLogin: () => {
      const calls = backlog;
      backlog = null;
      if (!calls?.length) return;
      log(`replaying ${calls.length} past calls over AMI`);
      void inBatches(calls, 10, (call) => report(call, publish)).then(() => log(`backfill done (${sent} sent)`));
    },
  });
  const publish = async (call: SimCall) => {
    for (const event of buildAmiEvents(call)) server.publish(event);
  };
  const port = await server.listen(options.amiPort);
  log(`AMI listening on :${port}. Live: ${options.callsPerMinute} calls/min`);
  await waitForApp();
  if (options.callsPerMinute <= 0) return;
  setInterval(() => {
    if (server.clientCount === 0) log('no AMI client connected; this call is lost, as with real AMI');
    void report(liveCall(), publish);
  }, 60_000 / options.callsPerMinute);
}

await (options.pbx === 'freeswitch' ? runFreeswitch() : runAsterisk());
