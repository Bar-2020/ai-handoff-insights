# AI Handoff Insights: discovery report

Omnitelecom's tokomni now answers calls with Hebrew AI voice agents that pass the caller to a human when they cannot finish. This prototype tells the contact-center manager why that happens, which reasons cost the most human time, and what to fix first. It reads the call records FreeSWITCH already produces and the AI agent's own transcripts, labels every unfinished call with an LLM, and counts the results in code.

How to run it is in the [README](README.md).

## 1. Problem exploration

### How I got to the problem

I started from the five areas in the brief and asked an AI assistant for candidate features. The first round was post-call wrap-up, call quality incident triage, real-time agent assist and voicemail triage. I first picked call quality triage, then switched to post-call wrap-up because it was simpler to explain. Planning it showed the weak point: it needs speech-to-text on phone audio, and so do live agent tips. Hebrew and Arabic speech-to-text on phone calls, with mixed languages, accents and noise, is the weakest link in such a pipeline, and I would not be able to tell whether a bad result came from my feature or from the transcription. A second round (asking questions about call data in plain language, a phone menu builder, message triage, fraud detection) did not convince me either.

So I looked at the company instead of the categories. Public sources say:

- Omnitelecom's flagship product, tokomni, is a cloud phone system and contact center that monitors and analyzes customer interactions ([omnitelecom.com](https://www.omnitelecom.com/?p=4978)).
- In September 2025 Omnitelecom launched a Hebrew system built on AI voice agents, where calls move "from a voice AI agent to a human when necessary" ([Haaretz labeled content](https://www.haaretz.com/haaretz-labels/2025-09-14/ty-article-labels-m/the-voice-ai-revolution-in-contact-centers/00000199-478c-d1c2-a799-dfcc6b280000), [omnitelecom.co.il](https://www.omnitelecom.co.il/ai-helps-contact-centers)).
- The analytics it describes are for people: call quality scores, sentiment, coaching. I found nothing public about analyzing why the AI agent hands calls over.

Then I checked whether this gap matters elsewhere:

- Contact-center vendors now sell analytics for AI agents next to human agents ([Calabrio Omni Agent Intelligence](https://www.calabrio.com/blog/meet-omni-agent-intelligence/), [Netomi analytics](https://netomi.com/platform/analytics)).
- Industry writing warns that containment (calls the AI finished alone) can hide failures, and that escalations must be split into planned ones (by design) and forced ones (the AI failed) ([CloudTalk on containment](https://www.cloudtalk.io/blog/ai-voice-agent-containment-rate/), [NiCE](https://www.nice.com/ai-virtual-agent-platform/virtual-agent-containment-rate), [CMSWire](https://www.cmswire.com/contact-center/the-deflection-fraud-when-voice-bot-containment-hides-customer-churn/)).
- None of the sources I found described a practical way to find the root causes behind forced escalations.

Limits of this research: the Omnitelecom article is sponsored content, so it is the company's own framing. Two Omnitelecom pages and the Haaretz piece could not be opened from my environment, so I relied on search summaries of them. I did not talk to Omnitelecom or its customers.

### The problem

When an AI agent cannot finish a call, the call goes to a human or the caller hangs up. Every such call costs human time, and the share of calls the AI finishes decides whether the AI agents pay for themselves. The reasons are inside thousands of transcripts in three languages. Nobody reads them, so the manager knows that the AI hands off 70 calls out of 100, but not that 30 of them are one missing price list.

## 2. Feature definition

**What it is.** A background service plus a dashboard. Every call the AI agent did not finish is analyzed once, after it ends. An LLM reads the redacted transcript and picks one failure category, a topic, the turn where it went wrong and a word-for-word quote, and names the specific gap in a short phrase, such as "Price of the 1 Gbps fiber plan". Code counts the results and the dashboard shows:

- KPIs against the previous period: containment rate, handoffs per 100 calls, human time after handoff, share of avoidable handoffs.
- A ranked list of reasons, each marked planned or avoidable, with its change, topics and real quotes. Opening a reason lists its specific gaps with a call count each, for example which prices or which areas the AI did not know.
- The share of handoffs by reason, the containment trend, and a comparison of AI agent profiles.
- "What to fix first": up to five actions, worded by the model, with counted calls, human time and an example call.
- Every number opens the calls behind it, down to the transcript with the failing turn marked.

**Who it is for.** The contact-center manager who owns the AI agent, and the Omnitelecom staff who configure agents for customers.

**What it solves.** It turns "the AI hands off too much" into a short, ranked list of fixable causes with evidence, and shows whether a fix worked the following week.

**Why it is valuable.**

- Each avoided handoff is human time saved. The dashboard shows how much time each reason costs, so the order of work follows the money.
- It builds trust in the AI agents: a customer who sees why calls fail, and sees the number drop after a fix, keeps using them.
- It fits Omnitelecom's direction: AI agents and human agents in one contact center, with analytics on both.
- It needs no new data. The PBX records and the bot's transcripts already exist.

## 3. AI usage

### Tools

| Tool | Used for |
| --- | --- |
| Claude Code (Anthropic), in a cloud session | Brainstorming, research with web search, planning in plan mode, writing the code, tests, docs and screenshots |
| Gemini and any OpenAI-compatible model | Inside the product: the classifier and the summary writer. Wired and tested with stubs; not run live here, because no API key was set in this environment |
| A rule-based mock | Inside the product: offline default, so the prototype runs without a key |

### How I used them

1. **Exploring.** I gave the assistant the brief and asked for problems in each area, then pushed back on each idea's weak point (speech-to-text quality, fraud patterns that need data I do not have).
2. **Researching.** I asked it to look up Omnitelecom online and to pick the handoff idea only if the product they launched actually needs it. It also looked up how a real FreeSWITCH reports calls (`mod_json_cdr` and the `mod_callcenter` variables), so the simulator and parser use the real format.
3. **Designing.** I worked in plan mode and rejected the plan several times with design questions: how to test it without a real phone system, how workers can run safely in parallel, why a Postgres queue and not RabbitMQ, how to handle different AI agent configurations. Each answer changed the plan.
4. **Building.** The assistant wrote the code in small commits, each with tests. I set the rules: TypeScript on both sides, React with Vite, one folder per component with separate style and types files, simple npm commands, Docker up and down.
5. **Checking.** It ran the whole stack in Docker, scaled workers to 3, restarted it, and took screenshots of the dashboard to look for layout problems.
6. **Reviewing.** At the end I asked for a review of every commit, the plan and the code. A code review pass found 12 bugs that the tests had missed, such as a FreeSWITCH record with only callflow times failing on Postgres, and a model without a key failing every job. Each fix came with a test. Checking the plan also showed that some types had drifted into code files, against my own rule.

## 4. Prompts and iterations

Example prompts (selected from the session, with spelling fixed and some shortened):

> "I want you to pick AI handoff insights only if it looks like the product you told me they launched actually needs it. And I want it to actually be kind of working: how is it going to interact with FreeSWITCH and Asterisk?"

> "Make sure the workers can work safely in parallel. Each call that gets sent to the insight worker doesn't get sent to another worker. Only if it fails, it should retry."

> "They may have a small and weak model that talks to a certain kind of clients, and a stronger, more expensive model for another kind, and they might have different weaknesses."

> "I think we should switch to BullMQ. Workers should receive jobs and not ask every couple of seconds."

### What worked

- **Making the assistant defend the plan.** Challenging the design before any code (testing without a real phone system, safe parallel workers, a Postgres queue versus RabbitMQ) exposed weak spots early, such as the speech-to-text risk.
- **Grounding in the real format.** Searching for the real `mod_json_cdr` body, then writing fixtures in that shape, made the parser testable and makes a real FreeSWITCH a configuration change.
- **Not trusting the model's output.** Requiring a word-for-word quote, fixed lists and counted numbers turned the LLM into a labeler that can be checked, instead of a writer that can invent.
- **Tests on every commit.** They caught real bugs: the mock's labels disagreed with a template's failure turn, BullMQ rejects `:` in job ids, and one test compared an all-time count with a 7-day count.
- **Looking at screenshots.** The dataviz checks and real screenshots found a "-0.0 pts" change with a down arrow, badges wrapping onto a second line, the same quote shown three times, and a trend axis so tall that the line looked flat.

### What did not work, and what changed

| First attempt | Problem | Change |
| --- | --- | --- |
| Post-call wrap-up, then live agent tips | Both depend on Hebrew and Arabic speech-to-text on phone audio | Use the AI agent's own transcript, after the call |
| A real Asterisk in Docker placing test calls | Heaviest option, and hard to verify without telecom knowledge | Simulators that send the real record formats over the real protocols |
| Simulating both FreeSWITCH and Asterisk, as the brief names both | Two ingest paths and two simulators for the same data: more to read, nothing new to show | FreeSWITCH only. Everything after ingest uses one call record, so Asterisk is one ingest module away |
| Synthetic calls in Hebrew, English and Arabic | Arabic showed nothing Hebrew did not, and added a third copy of every script | Hebrew and English. Hebrew is what Omnitelecom's agents speak; English keeps it readable for everyone |
| A pie chart of reasons | Angles are hard to compare | A share bar of the top five plus the rest, next to the ranked list |
| Job queue in Postgres (`SKIP LOCKED`, workers polling) | Workers ask for work on a timer | BullMQ on Redis: jobs are pushed, call id is the job id, plus a sweep that re-queues anything missed |
| AI agent configurations in scope | More complete, less clear | First removed; then added back as a light version (agent profile on every call, a filter and a comparison panel). Judging failures against each configuration stays future work |
| One label per reason, such as "missing knowledge" | Tells the manager what kind of problem it is, not what to add | The model also names the specific gap. Code counts calls per gap, so each reason opens to a list like "Price of the 500 Mbps plan: 103 calls" |
| Fetching Omnitelecom's pages directly | Blocked from the environment | Used search results, and said so in this report |

## 5. Decision making

| Idea | For | Against | Result |
| --- | --- | --- | --- |
| Call quality incident triage (CDR and RTP stats, AI-written incident summary) | Uses PBX data only | Most of the work is classic anomaly detection; hard for me to judge without telecom background | Dropped for a simpler idea |
| Post-call wrap-up (summary and disposition after the call) | Common pain for human agents | Speech-to-text quality in Hebrew and Arabic decides everything | Dropped |
| Real-time agent assist (live tips) | Visible, real time | Same speech-to-text risk, plus latency | Dropped |
| Voicemail triage | Small scope | Speech-to-text again; low impact | Dropped |
| Fraud detection | High value | Needs real calling patterns I do not have | Dropped |
| "Ask your call data" in plain language | No speech-to-text, answers are checkable numbers | Generic, not tied to the company's direction | Dropped |
| Phone menu builder, message triage | Close to the product (menus) or simple (messages) | Not tied to the AI agent launch; message triage is a common idea | Not picked |
| A supervisor watching several live AI agents | Matches the AI agent launch | Real-time streams and alerts are a lot for a prototype; still needs to know why agents fail | Kept as a follow-up |
| **AI handoff insights** | Matches what Omnitelecom just launched; uses data that already exists; batch, so it is cheap and testable; results can be checked against quotes | The value depends on the quality of the bot's transcripts | **Chosen** |

Choices inside the feature are listed in [docs/details.md](docs/details.md) under "All decisions". The main ones: analyze after the call and in batch, never on the live call; let the model label and let code count; reject any answer whose quote is not in the transcript; separate planned from avoidable handoffs.

## 6. Prototype explanation

### What I built

- A FreeSWITCH simulator that posts `mod_json_cdr` records over HTTP (form-encoded or JSON, Basic auth, with `mod_callcenter` variables).
- A simulated AI voice agent that sends each transcript to the app, in Hebrew (70%) or English (30%), for a fictional internet provider, "NetLine". Two agent profiles answer the calls: `residential` (small model, 70% of traffic) and `business` (large model, 30%), each with its own weak spots.
- The app: ingest and normalization, idempotent storage in Postgres, a BullMQ job per unfinished call, the summary scheduler, the API and the dashboard.
- Workers that redact, call the model, validate and save, with retries, a failed list and a Retry button. Any number of workers can run.
- Gemini, OpenAI-compatible and mock providers, switchable from the dashboard.
- `npm run test:accuracy` (accuracy against the known labels) and `npm run smoke` (checks a running stack).
- 195 tests: the parser on real-shaped samples, queue and store contracts on both the in-memory and the real Postgres and Redis versions, 3 workers on 50 jobs with each job run once, the API end to end with the simulator, and the React components.

### Real versus simulated

| Part | Status |
| --- | --- |
| FreeSWITCH | **Simulated.** It sends the real format over the real protocol. No SIP, no audio |
| AI voice agent and its transcripts | **Simulated.** 14 scripted conversation templates with filled-in details and ground-truth labels. Real calls are longer and messier |
| Calls, traffic, the company "NetLine" | **Synthetic.** Seeded, so the expected top reasons are known (fiber prices, then refunds, then misunderstandings) |
| Ingest, parsing, storage, queue, workers, retries | **Real.** Run in Docker with Postgres and Redis, 3 workers: 1,263 calls analyzed exactly once (415, 430 and 418 per worker); data survived a restart |
| LLM calls (Gemini, OpenAI-compatible) | **Real code, not run live here.** Tested with stubbed responses. A key is needed to run them |
| Default analysis | **Rules (mock).** Matches keywords written for the synthetic data, so its 100% accuracy score means nothing |
| Redaction, validation, aggregation, summary number check | **Real** |
| Dashboard | **Real** |

## 7. Architecture

```mermaid
flowchart LR
  subgraph PBX[Customer telephony]
    FS[FreeSWITCH<br/>mod_json_cdr]
    BOT[AI voice agent service]
  end
  FS -- HTTP POST per call --> APP
  BOT -- HTTP transcript --> APP
  APP[App: ingest, API, dashboard,<br/>summary scheduler] -- upsert --> PG[(Postgres)]
  APP -- one job per unfinished call --> RQ[(Redis / BullMQ)]
  RQ -- jobs pushed --> W[Workers x N]
  W -- redacted transcript --> LLM[LLM provider]
  W -- validated insight --> PG
  UI[Manager's browser] -- polls every 2 min --> APP
```

### How it fits a real system

- **FreeSWITCH** already posts a JSON record per call with `mod_json_cdr`. Pointing its `url` at the app is a config change.
- **The AI agent service** already has the transcript, because it converts speech to text to hold the conversation. It needs one HTTP call at the end of its part, and must set `ai_outcome` and the agent profile on the channel.
- Inside tokomni, the same flow would read from the platform's own call event bus instead of PBX hooks, and the dashboard would be a page in the existing product.

### Where it sits in the flow

Asynchronous and batch. Nothing runs during the call. A call is analyzed seconds to minutes after it ends; the summary is rewritten every few minutes. This is on purpose: the question "why does the AI fail" is answered by many calls, not one, and keeping the LLM out of the live call means no added latency and no risk to the call.

### Scalability

- **App:** stateless. Several copies can run behind a load balancer. The summary job takes a Postgres advisory lock, so only one copy writes it.
- **Workers:** scale out (`--scale worker=N`). BullMQ gives each job to one worker; a crashed worker's job returns to the queue.
- **Load:** one LLM call per unfinished call. The synthetic prompts are about 2,000 characters; real calls are longer. The cost grows with the number of failed calls, not all calls. At high volume: sample, use a small model first and a larger one only when it is unsure, and batch.
- **Storage:** calls are indexed by start time; aggregation reads one time window. Past millions of rows, pre-aggregated daily counts would replace reading insights row by row.
- **Multi-tenant:** a tenant id on every row and job, and a queue rate limit per tenant so one large customer does not delay others.

### Privacy

Phone numbers, ids and emails are masked before the transcript leaves for the model, and the dashboard shows the same masked text. In production: per-tenant retention, a model hosted in the right region or on premises (the OpenAI-compatible provider also works with a local model), and access control on transcripts.

## 8. Validation

### Did it help the manager? (product metrics)

| Metric | Target to prove value |
| --- | --- |
| Containment rate for customers who use the dashboard vs those who do not | Rises after fixes ship |
| Avoidable handoffs per 100 calls | Falls |
| Human minutes after handoff | Falls |
| Time from a new problem (for example a new price list) to seeing it as a top reason | Hours, not weeks |
| Fixes shipped that came from the "What to fix first" list | At least one per customer per month |
| Weekly active managers on the dashboard | Steady use after the first month |

### Is the AI right? (model metrics)

| Metric | How |
| --- | --- |
| Category accuracy, per language and per agent profile | Humans label a sample of real calls; compare with `npm run test:accuracy`-style scoring |
| Agreement between two human labelers | Shows how clear the categories are; the model cannot beat it |
| Share of answers rejected by validation | Rising means the prompt or model is drifting |
| Share of insights marked "other" | Rising means the category list is missing something |
| Precision of the top fix | Does the manager agree it is the main cause? |
| Gap wording | How often the same gap gets different wording, which splits its count |

### Does it run? (operational metrics)

Time from call end to insight, job failure rate, retries per job, LLM cost per analyzed call, queue length.

### Risks and failure cases

- **Wrong reasons.** A confident but wrong label sends the team to fix the wrong thing. Mitigations: the quote check, the "other" option, evidence on every row, human review of a sample.
- **Bad transcripts.** If the bot misheard the caller, the analysis inherits the error. A "misunderstanding" may really be a speech-to-text error. The bot's confidence per turn would help separate them.
- **Languages.** Quality in Hebrew, in mixed Hebrew and English calls, and in languages the prototype did not simulate (Arabic and Russian are common in Israeli call centers) may be lower than in English. Accuracy must be reported per language.
- **Optimizing the number.** Containment can be raised by making the bot refuse to transfer. Containment must be read with repeat calls and customer satisfaction.
- **Privacy and consent.** Transcripts go to a third-party model unless a local one is used.
- **Cost at volume.** Bounded by sampling and model choice.
- **Synthetic data.** Everything here was tested on scripted calls. Real calls have small talk, interruptions, several problems in one call, and silence.

## 9. Reflection

### What I would do next

1. Run Gemini and a local model on the accuracy test, then on a few hundred real, human-labeled calls, and publish accuracy per language and agent.
2. Judge each failure against the agent's configuration (prompt, tools, knowledge base version), and compare bot versions before and after a fix.
3. Alerts when a reason grows fast.
4. Let a person correct a label in the drawer, and use the corrections as test data for accuracy.
5. A Hebrew interface, since the users are Israeli managers.
6. Connect one real FreeSWITCH in a lab, end to end with a softphone and a simple bot.

### Limitations

- No real call, real PBX or real customer was involved.
- The live LLM path was not run, only tested with stubs.
- 8 categories and 8 topics are fixed for an internet provider. Another business would need its own topics.
- One reason per call. Real calls sometimes fail for two.
- Gaps are counted by their exact wording. The prompt asks for plain, repeatable phrases and code ignores case and spacing, but a real model will sometimes word the same gap two ways, which splits its count. With more time, similar gaps would be merged by a second model pass or by text embeddings.
- One quote per call. A failure often builds up over several lines (the AI asks the same thing again, or keeps missing what the caller means), and one sentence can't show that. With more time, the model would mark the whole stretch, from the first bad line to the transfer, and give a few quotes from it, each still checked against the transcript.
- The dashboard has no login or tenants.

## Glossary

| Term | Meaning |
| --- | --- |
| Handoff | The AI agent transfers the caller to a human |
| Containment rate | Share of calls the AI finished without a human |
| Planned handoff | A handoff by design, such as a policy that needs a person |
| Avoidable (forced) handoff | A handoff because the AI could not do its job |
| FreeSWITCH | An open-source phone switch that runs call centers |
| CDR | Call detail record: the record a phone switch writes for each call |
| `mod_json_cdr` | FreeSWITCH module that posts each CDR as JSON over HTTP |
| `mod_callcenter` | FreeSWITCH module for call queues and agents |
| BullMQ | A job queue library on top of Redis |
| LLM | Large language model |
