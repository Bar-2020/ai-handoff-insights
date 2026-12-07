# AI Handoff Insights

Shows a contact-center manager why AI voice agents hand calls to humans, and what to fix first. It reads call records from FreeSWITCH (an open-source phone system used in call centers) and the AI agent's transcripts. A large language model (LLM) labels every call the AI did not finish, and code counts the results.

Built for an AI product discovery assignment. FreeSWITCH and the AI agent are simulated; everything after the ingest endpoints is real. The write-up (problem, feature, decisions, validation) is in [REPORT.md](REPORT.md). This file covers running and configuring the prototype.

![Dashboard](screenshots/dashboard-light.png)

## How to run

You need Node 22, and Docker for the full stack.

```bash
npm run docker:up     # Postgres, Redis, app, worker, FreeSWITCH simulator
npm run smoke         # checks the running stack
npm run docker:down
```

Open http://localhost:3000. The simulator sends 14 days of past calls, then new calls every minute.

- More analysis workers: `docker compose up -d --scale worker=3`
- Stop and delete all data: `docker compose down -v`
- Change settings: copy `.env.example` to `.env`. Compose reads it.

Without Docker, everything runs in memory:

```bash
npm install
npm run dev           # open http://localhost:5173
npm test
```

The store and queue tests also run against real Postgres and Redis when you give them addresses:

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/test REDIS_URL=redis://localhost:6379 npm test
```

## Using a real model

The default model is a set of offline keyword rules (`mock`), so everything works without a key. To use an LLM, set its key in `.env` (Docker) or your shell (`npm run dev`), restart, and pick it in the dashboard's "Analysis model" menu. For Gemini, copy `.env.example` to `.env`, put your key after `GEMINI_API_KEY=` (get one at https://aistudio.google.com/apikey) and run `npm run docker:up` again. Without Docker, start with `GEMINI_API_KEY=your-key npm run dev`. The choice is saved and every worker uses it from its next job. If the chosen model's key is later removed, analysis falls back to the offline rules instead of failing every call.

**Analyzing the past calls with the model too.** The simulator sends 14 days of past calls as soon as it starts, and they are analyzed by whichever model is active at that moment. Two ways to have Gemini analyze them:

- **From the first start:** in `.env` set `LLM_PROVIDER=gemini` next to the key before the first `npm run docker:up` (or run `LLM_PROVIDER=gemini GEMINI_API_KEY=your-key npm run dev`). That is about 1,200 requests at once, so use a key whose rate limit allows it. A model picked on the dashboard is saved in the database and wins over `LLM_PROVIDER`.
- **After the switch:** picking a model only changes how new calls are analyzed. When the calls in the selected time range were analyzed by another model, a "Re-analyze N calls with Gemini" button appears next to the menu. It asks first, because it sends the masked transcripts to the model and spends your quota. It covers the range chosen at the top (choose "Last 30 days" to cover everything), and the button shows how many calls are still in line. A call's earlier analysis is replaced only when the new one passes the checks, so a call the model fails on keeps its old result and appears under "Analysis jobs" with a Retry button (and a "Re-analyze all failed" button puts every failed call back in line at once). Start with "Last 24 hours" if your key has a low rate limit.

**Seeing which model analyzed a call.** "All calls" in the header lists every call the AI did not finish in the selected range, newest first, and each row names the model and when it analyzed the call. The "Analyzed by" menu above the list shows only one model's calls, with a count per model, so a call that ended a minute ago and was analyzed by Gemini is easy to tell from older ones analyzed by the offline rules. An open call shows the same under its reason.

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

## Settings

| Variable | Default | Used by |
| --- | --- | --- |
| `DATABASE_URL` | none (memory) | app, worker |
| `REDIS_URL` | none (in-process queue) | app, worker. Needs `DATABASE_URL` |
| `RUN_WORKER` | `true` without Redis | app: also analyze calls in the app process |
| `WORKER_CONCURRENCY` | `4` | worker: calls analyzed at the same time |
| `INGEST_TOKEN` | `dev-ingest-token` | app and simulators: shared secret for `/ingest` |
| `LLM_PROVIDER` | `mock` | app, worker: model until one is picked on the dashboard. Set it before the first start to analyze the past calls with it too. Ignored if its key is missing |
| `SUMMARY_INTERVAL_MIN` | `2` | app: how often "What to fix first" is rewritten |
| `CALLS_PER_MIN`, `BACKFILL_DAYS`, `BACKFILL_PER_DAY` | 3, 14, 120 | simulator |

## How it works

```
FreeSWITCH ──HTTP──▶ ┌─────┐ ──▶ Postgres
                     │ app │
AI agent   ──HTTP──▶ └─────┘ ──▶ Redis (BullMQ) ──▶ workers x N ──▶ LLM
```

1. Ingest turns each FreeSWITCH record into one call record, stored by call id, so a resent record changes nothing. The AI agent's transcript is stored the same way. A call is analyzed once both have arrived, in either order.
2. If the AI did not finish the call, one job is queued with the call id as the job id, so a call is never queued twice.
3. A worker masks phone numbers, ids and emails, then asks the active model for a reason, topic, turn, quote and the specific gap (for example "Price of fiber with TV and a Wi-Fi extender"). The answer is rejected if the category or topic is unknown, the turn does not exist, or the quote is not word for word in the transcript. A rejection counts as a failed attempt. A call that another model analyzed earlier is analyzed again only when someone presses Re-analyze, and its old result stays until the new one passes these checks.
4. A job gets 3 attempts, 30 s and then 60 s apart. After that it stays in the failed list, shown on the dashboard with its error and a Retry button, or all together with "Re-analyze all failed". The "Analysis jobs" card also lists the calls still waiting, next in line first (with the attempts used and the last error for a call waiting to retry). If a worker crashes, another picks its job up.
5. Code counts the results. Each reason on the dashboard opens to a list of its specific gaps with a call count each, so "missing knowledge" becomes "which prices, which areas". Every 2 minutes the app counts the insights per range and agent and asks the model to word the top fixes. "Run summary now" does this at once for every range and agent. It does not analyze any call again, and the model is asked only when the top reasons or their gaps changed. Any number in that text that is not in the counts is rejected, and a template writes the text if the model fails.
6. The dashboard polls every 2 minutes (live panels every 10 s) and pauses while the tab is hidden.

Why it is built this way is in [REPORT.md](REPORT.md#decisions-inside-the-feature).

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

## API

`GET /api/health`, `GET /api/insights?range=24h|7d|30d&agent=`, `GET /api/calls?category=&agent=&range=&provider=`, `GET /api/calls/:id`, `GET /api/stats`, `GET /api/jobs` (counts, the next 50 waiting jobs and the newest 50 failed ones), `POST /api/jobs/:id/retry`, `POST /api/jobs/retry-failed` (puts every failed job back in line), `POST /api/summary/refresh`, `GET|PUT /api/settings/provider`, `GET /api/analysis?range=` (which models analyzed the calls, and how many the active model has not), `POST /api/analysis/reanalyze` with `{"range": "7d"}`.

## Project layout

```
backend/       Node app: API, ingest, queue, analysis and the worker
  analysis/    prompt, schema, validation, providers (Gemini, OpenAI-compatible, mock), counting, summary
  api/         dashboard endpoints
  cli/         accuracy test and smoke check
  ingest/      HTTP routes, FreeSWITCH record parser
  jobs/        queue interface, BullMQ and in-memory queues, enqueue rule, re-queue check, re-analysis, worker loop
  privacy/     masking of personal data
  store/       store interface, Postgres and in-memory stores, schema
  testing/     helpers, fixtures and shared test suites; only tests use these
  index.ts     starts the app: API, ingest, summary scheduler, dashboard files
  worker.ts    starts a standalone worker (the `worker` service in Docker)
frontend/      React dashboard built with Vite; one folder per component (Name.tsx, Name.module.css, Name.types.ts)
shared/        types, failure categories and synthetic call scenarios (Hebrew and English), used by both sides
simulator/     FreeSWITCH simulator (mod_json_cdr POSTs) and AI agent transcripts
screenshots/   dashboard screenshots
```

- **Tests sit next to the code** they test (`name.test.ts`). Fixtures are real-shaped FreeSWITCH records.
- **One `package.json` for everything.** The frontend packages (React, Recharts, Vite) are `devDependencies` because Vite bundles them at build time, so the Docker image only installs what the backend needs to run.
- **Two TypeScript configs:** `tsconfig.json` for Node code (backend, shared, simulator) and `frontend/tsconfig.json` for the browser. `npm run typecheck` checks both.
