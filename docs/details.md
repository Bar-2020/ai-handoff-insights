# Details

Reference for the [README](../README.md): settings, connecting a real FreeSWITCH, how the code is laid out, and the design decisions.

## Running

- `docker compose up -d --scale worker=3` runs more analysis workers.
- `docker compose down -v` stops the stack and deletes its data.
- To change settings, copy `.env.example` to `.env`. Compose reads it.
- The store and queue tests also run against real Postgres and Redis:

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/test REDIS_URL=redis://localhost:6379 npm test
```

## Using a real model

The default model is a set of offline keyword rules (`mock`), so everything works without a key. To use a large language model (LLM), set its key in `.env` (Docker) or your shell (`npm run dev`), restart, and pick it in the "Analysis model" menu. The choice is saved and every worker uses it from its next job. If the chosen model's key is later removed, analysis falls back to the offline rules instead of failing every call.

| Provider | Settings |
| --- | --- |
| Gemini | `GEMINI_API_KEY`, optional `GEMINI_MODEL` (default `gemini-3.5-flash`) |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Ollama, vLLM, Azure OpenAI | `OPENAI_BASE_URL`, `OPENAI_MODEL`, and a key if the server needs one. From Docker, a local Ollama is `http://host.docker.internal:11434/v1` |

To measure a model against the known labels of the synthetic calls:

```bash
npm run test:accuracy                                   # mock
npm run test:accuracy -- --provider gemini --count 100
```

It prints accuracy per category and language and the most common mistakes. The mock scores 100% because its rules were written for the same synthetic data, so that number says nothing about quality. The test is for comparing real models and prompt changes.

## Environment variables

| Variable | Default | Used by |
| --- | --- | --- |
| `DATABASE_URL` | none (memory) | app, worker |
| `REDIS_URL` | none (in-process queue) | app, worker. Needs `DATABASE_URL` |
| `RUN_WORKER` | `true` without Redis | app: also analyze calls in the app process |
| `WORKER_CONCURRENCY` | `4` | worker: calls analyzed at the same time |
| `INGEST_TOKEN` | `dev-ingest-token` | app and simulators: shared secret for `/ingest` |
| `LLM_PROVIDER` | `mock` | app, worker: model until one is picked on the dashboard. Ignored if its key is missing |
| `SUMMARY_INTERVAL_MIN` | `2` | app: how often "What to fix first" is rewritten |
| `CALLS_PER_MIN`, `BACKFILL_DAYS`, `BACKFILL_PER_DAY` | 3, 14, 120 | simulator |

## Connecting a real FreeSWITCH

FreeSWITCH can post a JSON record of every finished call to a web address. Load its `mod_json_cdr` module and point it at the app (`conf/autoload_configs/json_cdr.conf.xml`):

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

The parser reads the standard call times, the queue variables of FreeSWITCH's `mod_callcenter` module (`cc_queue_joined_epoch`, `cc_queue_answered_epoch`, `cc_queue_terminated_epoch` and their variants) and two variables the AI agent sets on the call before it ends its part: `ai_outcome` (`resolved`, `handoff` or `caller_hangup`) and `ai_agent` (the agent profile, for example a small model for home customers). Without `ai_outcome` it falls back to `sip_hangup_disposition`. Form-encoded and raw JSON bodies both work.

**The AI agent service** posts each transcript when its part of the call ends:

```http
POST /ingest/transcripts
Authorization: Bearer YOUR_INGEST_TOKEN
Content-Type: application/json

{
  "pbx": "freeswitch",
  "callId": "<FreeSWITCH channel uuid>",
  "language": "he",
  "agentId": "residential",
  "agentModel": "small-fast-v2",
  "botVersion": "v12",
  "turns": [{ "speaker": "bot", "text": "...", "atSec": 0 }, { "speaker": "caller", "text": "...", "atSec": 4 }]
}
```

A call is analyzed once both its record and its transcript have arrived, in either order.

## How a call is processed

The diagram is in the [README](../README.md#how-it-works).

1. Ingest turns each FreeSWITCH record into one call record, stored by call id, so a resent record changes nothing.
2. When a call has both its record and its transcript and the AI did not finish it, one job is queued with the call id as the job id.
3. A worker masks phone numbers, ids and emails, sends the transcript to the active model and gets back a category, topic, turn, quote and gap. It rejects the answer if the category or topic is unknown, the turn does not exist, or the quote is not word for word in the transcript. A rejection counts as a failed attempt.
4. A job gets 3 attempts, 30 s and then 60 s apart. After that it stays in the failed list, shown on the dashboard with its error and a Retry button. If a worker crashes, another picks its job up.
5. Every 2 minutes the app counts the insights per range and agent and asks the model to word the top fixes. Any number in that text that is not in the counts is rejected, and a template writes the text if the model fails.
6. The dashboard polls every 2 minutes (live panels every 10 s) and pauses while the tab is hidden.

## Folders

```
shared/        types, failure categories, synthetic call scenarios (Hebrew and English)
simulator/     FreeSWITCH simulator (mod_json_cdr POSTs) and AI bot transcripts
server/
  ingest/      HTTP routes, FreeSWITCH record parser
  jobs/        job queue interface, BullMQ and in-memory queues, enqueue rule, re-queue check
  analysis/    prompt, schema, validation, providers (Gemini, OpenAI-compatible, mock), counting, summary
  store/       store interface, Postgres and in-memory stores, schema.sql
  privacy/     masking of personal data
  api/         dashboard endpoints
  cli/         accuracy test and smoke
worker/        standalone worker process
web/src/       React dashboard; one folder per component (Name.tsx, Name.module.css, Name.types.ts)
tests/         mirrors the folders above; fixtures are real-shaped FreeSWITCH records
```

## API

`GET /api/health`, `GET /api/insights?range=24h|7d|30d&agent=`, `GET /api/calls?category=&agent=&range=`, `GET /api/calls/:id`, `GET /api/stats`, `GET /api/jobs`, `POST /api/jobs/:id/retry`, `POST /api/summary/refresh`, `GET|PUT /api/settings/provider`.

## All decisions

- **Insights on calls, not live help.** "Why does the AI fail" needs many calls, not one. Analysis after the call is cheaper, can use the full transcript and never delays a live call.
- **Transcripts from the AI agent, not from audio.** The agent already turns speech into text to talk to the caller. Reusing it avoids a second speech-to-text pass, the weakest part of any Hebrew voice pipeline.
- **A simulator instead of a real phone system.** A real FreeSWITCH with an AI agent needs SIP clients, audio and a bot. The simulator sends what FreeSWITCH sends (`mod_json_cdr` bodies over HTTP) and the parser is tested on that format, so connecting a real FreeSWITCH is configuration, not code.
- **FreeSWITCH only.** The brief names FreeSWITCH and Asterisk, and both do the same job here. FreeSWITCH sends each finished call as one HTTP request. Asterisk needs a live connection (its AMI event interface) that the app must log in to, keep open and reconnect, with several events per call to stitch together. Everything after ingest uses one call record, so adding Asterisk later is one ingest module.
- **BullMQ on Redis for jobs.** BullMQ is a job queue library that uses Redis. Workers get jobs pushed instead of polling, the call id is the job id so a call is never queued twice, and retries, backoff, crashed-worker recovery and the failed list come built in. Because a call and its job live in two systems, a check every 5 minutes re-queues any call that has a transcript but no insight.
- **The LLM labels, code counts.** The model picks a category, topic, turn and quote from fixed lists, plus a short phrase for the specific gap. Every dashboard number is counted in code, and the summary text is checked for numbers that are not in the counts.
- **Specific gaps, counted.** A category says what kind of problem it is, and the gap says what to fix ("Price of the 1 Gbps fiber plan"). The prompt asks for short, plain English phrases so the same gap gets the same words in every language, and code groups them ignoring case and spacing.
- **Quotes must be real.** An answer whose quote is not in the transcript is rejected. This is the main guard against made-up reasons, and every reason links to calls you can read.
- **Planned vs avoidable handoffs.** A handoff is planned when it is by design ("policy requires a human", "caller asked for a human") and avoidable when the AI failed. Mixing them hides the fixable part, so planned ones are marked and kept out of the fixes.
- **Switchable model.** Gemini, any OpenAI-compatible server (including a local Ollama) and offline rules sit behind one interface. The active one is chosen on the dashboard, and each insight records which model wrote it.
- **AI agent profiles.** Each call carries the profile of the agent that answered it (the `ai_agent` variable). Every panel filters by agent and one panel compares them, because a small model for home customers and a large one for business customers fail in different ways.
- **Hebrew and English calls.** Omnitelecom's AI agents speak Hebrew, so the synthetic calls are 70% Hebrew and 30% English. Quotes stay in the caller's language, while labels and gaps are in English so they can be counted. A third language (Arabic, in an earlier version) showed nothing new.
- **Share bar, not a pie.** Lengths on one line are easier to compare than angles, and colors stay tied to the reason, not its rank.
- **Polling, not push.** The numbers change every few minutes, so polling every 2 minutes is simpler than WebSockets and pauses with the tab.

## Future work

Judging each failure against the agent's own setup (prompt, tools, knowledge base version), alerts when a reason grows quickly, human review of a sample to measure models on real calls, sampling and a cheaper first model for high volumes, retention rules for transcripts, and a Hebrew interface.
