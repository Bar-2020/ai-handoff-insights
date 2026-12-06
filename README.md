# AI Handoff Insights

Shows a contact-center manager why AI voice agents hand calls to humans, and what to fix first. It reads FreeSWITCH and Asterisk call records and the AI agent's transcripts. An LLM labels every call the AI did not finish, and code counts the results.

Built for an AI product discovery assignment. The PBXs and the AI agent are simulated; everything after the ingest endpoints is real. The write-up is in [REPORT.md](REPORT.md). Settings, real PBX setup, the API and all decisions are in [docs/details.md](docs/details.md).

![Dashboard](docs/images/dashboard-light.png)

## How to run

You need Node 22, and Docker for the full stack.

```bash
npm run docker:up     # Postgres, Redis, app, worker, FreeSWITCH and Asterisk simulators
npm run smoke         # checks the running stack
npm run docker:down
```

Open http://localhost:3000. The simulators send 14 days of past calls, then new calls every minute.

Without Docker, everything runs in memory:

```bash
npm install
npm run dev           # open http://localhost:5173
npm test
```

The default model is offline rules, so no key is needed. To use Gemini, OpenAI or a local Ollama, set its key in `.env` and pick it in the dashboard's "Analysis model" menu.

## How it works

```
FreeSWITCH  ──HTTP──▶ ┌─────┐ ──▶ Postgres
Asterisk   ◀──AMI──── │ app │
AI agent    ──HTTP──▶ └─────┘ ──▶ Redis (BullMQ) ──▶ workers x N ──▶ LLM
```

1. Call records and transcripts are stored by call id, so resent data changes nothing.
2. Each call the AI did not finish becomes one job.
3. A worker masks personal data and asks the model for a reason, topic, turn and quote. An answer whose quote is not in the transcript is rejected. After 3 failed attempts the call is listed with a Retry button.
4. Code counts the results. The dashboard refreshes every 2 minutes.

## Key decisions

- **After the call, not live.** Finding why the AI fails takes many calls. Batch analysis is cheaper and adds no latency to calls.
- **The AI agent's own transcripts.** No second speech-to-text pass on Hebrew and Arabic phone audio.
- **Simulators that use the real formats** (`mod_json_cdr`, AMI). Connecting a real PBX is configuration, not code.
- **The LLM labels, code counts.** Every number is counted in code, and every quote must appear in the call.
- **Planned vs avoidable handoffs.** Calls that must go to a human by policy are kept apart from real failures.
- **BullMQ.** Jobs are pushed to workers, and the call id is the job id, so no call is analyzed twice.

## Future work

Judging failures against each AI agent's configuration, alerts when a reason grows fast, accuracy on real labeled calls, and a Hebrew interface.
