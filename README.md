# AI Handoff Insights

When an AI voice agent cannot finish a call, it transfers the caller to a human or the caller hangs up. This service reads the call records from FreeSWITCH and Asterisk and the AI agent's transcripts, asks an LLM why each of those calls failed, and shows a contact-center manager what to fix first: the top reasons, their trend, the human time they cost and real quotes.

It was built for an AI product discovery assignment. The PBXs and the AI agent are simulated; everything after the ingest endpoints is the real code path. The full write-up is in [REPORT.md](REPORT.md).

![Dashboard](docs/images/dashboard-light.png)

## How to run

You need Node 22 and, for the full stack, Docker.

### Full stack in Docker

```bash
npm run docker:up        # docker compose up --build -d
```

Open http://localhost:3000. The two simulators send 14 days of past calls on start, then 3 new calls per minute each. Analysis of the backfill takes under a minute with the mock model.

```bash
npm run smoke            # checks both PBXs, the workers, the API and the summary
docker compose up -d --scale worker=3    # more analysis workers
npm run docker:down      # stop (data stays in volumes)
docker compose down -v   # stop and delete the data
```

To change settings, copy `.env.example` to `.env`. Compose reads it.

### Without Docker

```bash
npm install
npm run dev
```

This starts the API, the Vite dev server and both simulators in one terminal, with an in-memory store and queue. Open http://localhost:5173. Nothing else needs to be installed.

### Tests

```bash
npm test                 # all tests, offline, no keys, no Docker
npm run typecheck
```

The store and queue contract tests also run against real Postgres and Redis when these are set:

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/test REDIS_URL=redis://localhost:6379 npm test
```

### Using a real model

The default model is a set of offline rules (`mock`), so everything works without a key. To use an LLM, set its key in `.env` (Docker) or your shell (`npm run dev`), restart, and pick it in the "Analysis model" dropdown. The choice is saved and every worker uses it from its next job. If the chosen model's key is later removed, analysis falls back to the offline rules instead of failing every call.

| Provider | Settings |
| --- | --- |
| Gemini | `GEMINI_API_KEY`, optional `GEMINI_MODEL` (default `gemini-3.5-flash`) |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Ollama, vLLM, Azure OpenAI | `OPENAI_BASE_URL`, `OPENAI_MODEL`, and a key if the server needs one. From Docker, a local Ollama is `http://host.docker.internal:11434/v1` |

To measure a model against the labels of the synthetic calls:

```bash
npm run eval                                   # mock
npm run eval -- --provider gemini --count 100
```

It prints accuracy per category and language and the most common mistakes. The mock scores 100% because its rules were written for the same synthetic data, so that number says nothing about quality. The eval is there to compare real models and prompt changes.

### Environment variables

| Variable | Default | Used by |
| --- | --- | --- |
| `DATABASE_URL` | none (memory) | app, worker |
| `REDIS_URL` | none (in-process queue) | app, worker. Needs `DATABASE_URL` |
| `RUN_WORKER` | `true` without Redis | app: also analyze calls in the app process |
| `WORKER_CONCURRENCY` | `4` | worker: calls analyzed at the same time |
| `INGEST_TOKEN` | `dev-ingest-token` | app and simulators: shared secret for `/ingest` |
| `AMI_HOST`, `AMI_PORT`, `AMI_USERNAME`, `AMI_SECRET` | off, 5038, `insights`, `dev-ami-secret` | app: Asterisk manager connection |
| `LLM_PROVIDER` | `mock` | app, worker: model until one is picked on the dashboard. Ignored if its key is missing |
| `SUMMARY_INTERVAL_MIN` | `2` | app: how often "What to fix first" is rewritten |
| `CALLS_PER_MIN`, `BACKFILL_DAYS`, `BACKFILL_PER_DAY` | 3, 14, 120 | simulators |

### Connecting a real PBX

**FreeSWITCH.** Load `mod_json_cdr` and point it at the app (`conf/autoload_configs/json_cdr.conf.xml`):

```xml
<configuration name="json_cdr.conf" description="JSON CDR">
  <settings>
    <param name="url" value="https://insights.example.com/ingest/freeswitch/cdr"/>
    <param name="cred" value="freeswitch:YOUR_INGEST_TOKEN"/>
    <param name="auth-scheme" value="basic"/>
    <param name="encode" value="true"/>
    <param name="log-b-leg" value="false"/>
    <param name="retries" value="3"/>
    <param name="delay" value="5"/>
  </settings>
</configuration>
```

The parser reads the standard call times, the `mod_callcenter` variables (`cc_queue_joined_epoch`, `cc_queue_answered_epoch`, `cc_queue_terminated_epoch` and their variants) and two variables the AI agent sets on the channel before it ends its part: `ai_outcome` (`resolved`, `handoff` or `caller_hangup`) and `ai_agent` (the agent profile). Without `ai_outcome` it falls back to `sip_hangup_disposition`. Form-encoded and raw JSON bodies both work.

**Asterisk.** The app logs in to the manager interface and listens for `Cdr` and queue events. In `manager.conf`:

```ini
[insights]
secret = YOUR_AMI_SECRET
read = cdr,agent
write =
permit = 10.0.0.0/255.0.0.0
```

In `cdr_manager.conf`, set `enabled = yes`. The AI agent writes its result to the CDR before the call continues to `Queue()`, for example `Set(CDR(userfield)=ai_outcome=handoff;agent=residential;bot=v12)`. Then set `AMI_HOST` and the other `AMI_*` variables on the app.

**The AI agent service** posts each transcript when its part of the call ends:

```http
POST /ingest/transcripts
Authorization: Bearer YOUR_INGEST_TOKEN
Content-Type: application/json

{
  "pbx": "freeswitch",
  "callId": "<FreeSWITCH uuid or Asterisk UniqueID>",
  "language": "he",
  "agentId": "residential",
  "agentModel": "small-fast-v2",
  "botVersion": "v12",
  "turns": [{ "speaker": "bot", "text": "...", "atSec": 0 }, { "speaker": "caller", "text": "...", "atSec": 4 }]
}
```

A call is analyzed once both its record and its transcript have arrived, in either order.

## Project

```
freeswitch-sim ──HTTP mod_json_cdr──▶ ┌────────────────────┐        ┌──────────┐
asterisk-sim ◀──AMI TCP 5038 (login)─ │ app                │◀──────▶│ Postgres │ calls, transcripts, insights,
  both ───────HTTP transcripts──────▶ │ ingest, API, UI,   │        └──────────┘ summaries, settings
                                      │ summary scheduler  │──jobs─▶┌──────────┐
                                      └────────────────────┘        │ Redis    │ BullMQ queue
                                                                    └────┬─────┘
                                      ┌────────────────────┐  jobs pushed│
                                      │ worker (x N)       │◀────────────┘
                                      │ redact, ask model, │──insights──▶ Postgres
                                      │ validate, save     │
                                      └────────────────────┘
```

1. Ingest turns each PBX's record into one `CallRecord` and upserts it by call id, so a resent record changes nothing.
2. When a call has both its record and its transcript and the AI did not finish it, one job is queued with the call id as its job id.
3. A worker takes the job, masks phone numbers, ids and emails, sends the whole transcript to the active model and checks the answer: known category and topic, a turn index that exists, and a quote that appears word for word in the transcript. A failed check counts as a failed attempt.
4. A job gets 3 attempts, 30 s and then 60 s apart. After that it stays in the failed list, and the dashboard shows it with its error and a Retry button. A crashed worker's job is picked up again by another worker.
5. Every 2 minutes the app counts the insights per range and agent, asks the model to word the top fixes, and rejects any number in the text that is not in the counts. If the model fails, a template writes the text.
6. The dashboard polls every 2 minutes (live panels every 10 s) and pauses while the tab is hidden.

```
shared/        types, failure taxonomy, synthetic call scenarios (he/en/ar), AMI framing
simulator/     FreeSWITCH (mod_json_cdr POSTs) and Asterisk (AMI server) simulators, AI bot transcripts
server/
  ingest/      HTTP routes, FreeSWITCH CDR parser, AMI client, Asterisk event tracker
  jobs/        JobQueue interface, BullMQ and in-memory queues, enqueue rule, reconcile sweep
  analysis/    prompt, schema, validation, providers (Gemini, OpenAI-compatible, mock), aggregation, summary
  store/       Store interface, Postgres and in-memory stores, schema.sql
  privacy/     redaction
  api/         dashboard endpoints
  cli/         eval and smoke
worker/        standalone worker process
web/src/       React dashboard; one folder per component (Name.tsx, Name.module.css, Name.types.ts)
tests/         mirrors the folders above; fixtures are real-shaped CDR and AMI samples
```

API: `GET /api/health`, `GET /api/insights?range=24h|7d|30d&agent=`, `GET /api/calls?category=&agent=&range=`, `GET /api/calls/:id`, `GET /api/stats`, `GET /api/jobs`, `POST /api/jobs/:id/retry`, `POST /api/summary/refresh`, `GET|PUT /api/settings/provider`.

## Decisions

- **Insights on calls, not live help.** The problem is "why does the AI fail", which needs many calls, not one. Batch analysis after the call is cheaper, can use the full transcript and never adds latency to a live call.
- **Transcripts from the AI agent, not from audio.** The AI agent already turns speech into text to talk to the caller. Reusing its text avoids a second speech-to-text pass, which is the weakest part of any Hebrew and Arabic voice pipeline.
- **Simulators instead of real PBXs.** A real FreeSWITCH or Asterisk with an AI agent needs SIP clients, audio and a bot. The simulators send what the real systems send (mod_json_cdr bodies, AMI events over TCP), and the parsers were tested on those formats, so connecting a real PBX is configuration, not code.
- **HTTP for FreeSWITCH, AMI for Asterisk.** These are the standard ways each one reports finished calls. AMI is a long-lived TCP login, so the client reconnects with backoff and handles events in any order.
- **BullMQ on Redis for jobs.** Workers wait on Redis and get jobs pushed, with no polling. The call id is the job id, so a call is never queued twice; retries, backoff, stalled-job recovery and the failed list come built in. Postgres still holds all data. Because the call and its job are written to two systems, a sweep every 5 minutes re-queues any failed call that has a transcript but no insight.
- **The LLM labels, code counts.** The model only picks a category, topic, turn and quote per call, from fixed lists. Every number on the dashboard is counted in code. The summary text is checked for numbers that are not in the counts.
- **Quotes must be real.** An answer whose quote is not in the transcript is rejected. This is the main guard against made-up reasons, and the dashboard links every reason to calls you can read.
- **Planned vs avoidable.** "Policy requires a human" and "caller asked for a human" are by design. Mixing them with real failures hides the fixable part, so they are marked and kept out of the fixes.
- **Switchable model.** Gemini, any OpenAI-compatible server (including a local Ollama) and offline rules sit behind one interface. The active one is chosen on the dashboard and stored, and each insight records which model wrote it.
- **AI agent profiles.** Calls carry the agent profile that answered them (`ai_agent` in FreeSWITCH, `agent=` in the Asterisk user field). Every panel filters by agent and one panel compares them, because a small model for home customers and a large one for business customers fail in different ways.
- **Share bar, not a pie.** The share of reasons is one bar of the top five plus the rest. Lengths on one line are easier to compare than angles, and colors stay tied to the reason, not its rank.
- **Polling, not push.** The numbers change every few minutes. Polling every 2 minutes is simpler than WebSockets and pauses with the tab.

## Future work

- Judge each failure against the agent's own configuration (its prompt, tools and knowledge base version), and compare bot versions before and after a fix.
- Alerts when a reason grows quickly, such as a new price list that the AI does not know.
- Human review of a sample of insights, to measure each model on real calls instead of synthetic ones.
- Sampling and a cheaper model for high volumes, with the larger model only for unclear cases.
- Retention rules and per-tenant keys for transcripts.
- A Hebrew interface.
