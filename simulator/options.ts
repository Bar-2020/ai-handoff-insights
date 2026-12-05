import { parseArgs } from 'node:util';
import type { SimulatorOptions } from './types.js';

const USAGE = `Usage: simulator --pbx=freeswitch|asterisk [options]

  --ingest-url=URL       app base URL (INGEST_URL, default http://localhost:3000)
  --rate=N               new calls per minute (CALLS_PER_MIN, default 3)
  --backfill-days=N      days of past calls to send at start (BACKFILL_DAYS, default 14, 0 = none)
  --backfill-per-day=N   past calls per day (BACKFILL_PER_DAY, default 120)
  --seed=N               random seed (SEED)
  --cdr-encoding=form|json   FreeSWITCH body format (CDR_ENCODING, default form)
  --ami-port=N           Asterisk manager port (AMI_PORT, default 5038)`;

function number(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) ? parsed : fallback;
}

export function readOptions(argv: string[], env: NodeJS.ProcessEnv): SimulatorOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      pbx: { type: 'string' },
      'ingest-url': { type: 'string' },
      rate: { type: 'string' },
      'backfill-days': { type: 'string' },
      'backfill-per-day': { type: 'string' },
      seed: { type: 'string' },
      'cdr-encoding': { type: 'string' },
      'ami-port': { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  const pbx = values.pbx ?? env.PBX_TYPE;
  if (values.help || (pbx !== 'freeswitch' && pbx !== 'asterisk')) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  const encoding = values['cdr-encoding'] ?? env.CDR_ENCODING ?? 'form';
  return {
    pbx,
    ingestUrl: (values['ingest-url'] ?? env.INGEST_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
    ingestToken: env.INGEST_TOKEN || 'dev-ingest-token',
    callsPerMinute: number(values.rate ?? env.CALLS_PER_MIN, 3),
    backfillDays: number(values['backfill-days'] ?? env.BACKFILL_DAYS, 14),
    backfillPerDay: number(values['backfill-per-day'] ?? env.BACKFILL_PER_DAY, 120),
    seed: number(values.seed ?? env.SEED, pbx === 'freeswitch' ? 1 : 2),
    cdrEncoding: encoding === 'json' ? 'json' : 'form',
    amiPort: number(values['ami-port'] ?? env.AMI_PORT, 5038),
    amiUsername: env.AMI_USERNAME || 'insights',
    amiSecret: env.AMI_SECRET || 'dev-ami-secret',
  };
}
