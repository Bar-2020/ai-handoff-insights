# AI Handoff Insights: discovery report

Omnitelecom's cloud contact center, tokomni, now answers calls with Hebrew AI voice agents that hand the caller to a human when they cannot finish the call. This prototype tells the contact-center manager why that happens, which reasons cost the most human time, and what to fix first. It reads the call records that FreeSWITCH (an open-source phone system used in call centers) already writes and the AI agent's own transcripts. A large language model (LLM) labels every call the AI did not finish, and code counts the results.

To run it, see the [README](README.md).

## 1. Problem exploration

### How I got to the problem

I started from the five areas in the brief and asked an AI assistant for ideas: post-call wrap-up, call quality incident summaries, real-time agent tips and voicemail sorting. Planning them showed a shared weak point: most need speech-to-text on phone audio. Hebrew and Arabic speech-to-text on phone calls (mixed languages, accents, noise) is the weakest link in such a pipeline, and I could not have told whether a bad result came from my feature or from the transcription. A second round (asking questions about call data in plain language, a phone menu builder, message sorting, fraud detection) did not convince me either.

So I looked at the company instead of the categories:

- tokomni is a cloud phone system and contact center that monitors and analyzes customer interactions ([omnitelecom.com](https://www.omnitelecom.com/?p=4978)).
- In September 2025 Omnitelecom launched a Hebrew system built on AI voice agents, where calls move "from a voice AI agent to a human when necessary" ([Haaretz labeled content](https://www.haaretz.com/haaretz-labels/2025-09-14/ty-article-labels-m/the-voice-ai-revolution-in-contact-centers/00000199-478c-d1c2-a799-dfcc6b280000), [omnitelecom.co.il](https://www.omnitelecom.co.il/ai-helps-contact-centers)).
- The analytics it describes are for people: call quality scores, sentiment, coaching. I found nothing public about why the AI agent hands calls over.

The same gap shows up elsewhere. Vendors now sell analytics for AI agents next to human agents ([Calabrio](https://www.calabrio.com/blog/meet-omni-agent-intelligence/), [Netomi](https://netomi.com/platform/analytics)). Industry writing warns that counting only the calls the AI finished alone can hide failures, and that handoffs must be split into planned ones (by design, for example a policy that needs a person) and avoidable ones (the AI failed) ([CloudTalk](https://www.cloudtalk.io/blog/ai-voice-agent-containment-rate/), [NiCE](https://www.nice.com/ai-virtual-agent-platform/virtual-agent-containment-rate), [CMSWire](https://www.cmswire.com/contact-center/the-deflection-fraud-when-voice-bot-containment-hides-customer-churn/)). None of the sources described a practical way to find the root causes behind avoidable handoffs.

Limits: the Omnitelecom article is sponsored content, so it is the company's own framing. Two Omnitelecom pages and the Haaretz piece could not be opened from my environment, so I relied on search summaries. I did not talk to Omnitelecom or its customers.

### The problem

When an AI agent cannot finish a call, it hands the caller to a human or the caller hangs up. Every such call costs human time, and the share of calls the AI finishes on its own decides whether the AI agents pay for themselves. The reasons are buried in thousands of transcripts in several languages. Nobody reads them, so the manager knows that the AI hands off 70 calls out of 100, but not that 30 of them are one missing price list.

## 2. Feature definition

**What it is.** A background service plus a dashboard. Every call the AI agent did not finish is analyzed once, after it ends. An LLM reads the transcript with personal data masked and picks one failure category, a topic, the turn where it went wrong and a word-for-word quote. It also names the specific gap in a short phrase, such as "Price of the 1 Gbps fiber plan". Code counts the results. Each reason is marked planned (a human is required by policy, such as cancellations) or avoidable (the AI failed). The dashboard shows:

- Headline numbers against the previous period: share of calls the AI finished on its own, handoffs per 100 calls, human time after handoff, share of avoidable handoffs.
- A ranked list of reasons with their change, topics and real quotes. Opening a reason lists its specific gaps with a call count each, for example which prices or areas the AI did not know.
- The share of handoffs by reason, the share of calls the AI finished over time, and a comparison of agent profiles (the AI setups that answer calls, such as a small model for home customers and a large one for business customers).
- "What to fix first": up to five actions, worded by the model, with counted calls, human time and an example call.
- Every number opens the calls behind it, down to the transcript with the failing turn marked.

**Who it is for.** The contact-center manager who owns the AI agent, and the Omnitelecom staff who configure agents for customers.

**What it solves.** It turns "the AI hands off too much" into a short, ranked list of fixable causes with evidence, and shows whether a fix worked the following week.

**Why it is valuable.** Each avoided handoff saves human time, and the dashboard shows what each reason costs, so the order of work follows the money. A customer who sees why calls fail, and sees the number drop after a fix, keeps using the AI agents. It fits Omnitelecom's direction (AI agents and human agents in one contact center, with analytics on both) and needs no new data.

## 3. AI usage

| Tool | Used for |
| --- | --- |
| Claude Code (Anthropic), in a cloud session | Brainstorming, web research, planning, writing the code, tests, docs and screenshots |
| Gemini and any OpenAI-compatible model | Inside the product: the classifier and the summary writer. Run live with Gemini (`gemini-3.5-flash`) on the synthetic calls. The OpenAI-compatible provider is covered by tests with fake responses |
| A rule-based mock | Inside the product: the offline default, so the prototype runs without a key |

How I used the assistant:

1. **Exploring and researching.** I asked for problems in each area and pushed back on each idea's weak point. I asked it to look up Omnitelecom, and to pick the handoff idea only if their launched product needs it. It also looked up how a real FreeSWITCH reports calls (the `mod_json_cdr` module, which posts a JSON record per call, and the `mod_callcenter` queue variables), so the simulator and parser use the real format.
2. **Designing.** I worked in plan mode and rejected the plan several times with design questions: how to test it without a real phone system, how workers can run safely in parallel, why a Postgres queue and not RabbitMQ, how to handle different AI agent setups. Each answer changed the plan.
3. **Building and checking.** The assistant wrote the code in small commits, each with tests, under my rules: TypeScript on both sides, React with Vite, one folder per component, simple npm commands. It ran the whole stack in Docker with 3 workers and looked at dashboard screenshots for layout problems.
4. **Reviewing.** At the end I asked for a review of every commit, the plan and the code. It found 12 bugs the tests had missed, such as a FreeSWITCH record with only call-flow times failing on Postgres, and a model without a key failing every job. Each fix came with a test.

## 4. Prompts and iterations

Example prompts (selected from the session, with spelling fixed and some shortened):

> "I want you to pick AI handoff insights only if it looks like the product you told me they launched actually needs it. And I want it to actually be kind of working: how is it going to interact with FreeSWITCH and Asterisk?"

> "Make sure the workers can work safely in parallel. Each call that gets sent to the insight worker doesn't get sent to another worker. Only if it fails, it should retry."

> "Why do you use Postgres for the queue? Perhaps it's better to use RabbitMQ. If you do choose to use it, do you still need Postgres?"

> "I think we should switch to BullMQ. Workers should receive jobs and not ask every couple of seconds."

> "They may have a small and weak model that talks to a certain kind of clients, and a stronger, more expensive model for another kind, and they might have different weaknesses."

> "If there's missing knowledge, we need to know the exact knowledge that is missing ... perhaps you can make each reason expandable and then have a list for all the missing knowledge."

### What worked

- **Making the assistant defend the plan.** Challenging the design before any code (testing without a real phone system, safe parallel workers, a Postgres queue versus RabbitMQ) exposed weak spots early, such as the speech-to-text risk.
- **Not trusting the model's output.** Requiring a word-for-word quote, fixed lists and counted numbers turned the LLM into a labeler that can be checked, instead of a writer that can invent.
- **Tests and screenshots on every change.** Tests caught real bugs (BullMQ rejects `:` in job ids, one test compared an all-time count with a 7-day count). Screenshots caught a "-0.0 pts" change with a down arrow, the same quote shown three times, and a trend axis so tall that the line looked flat.

### What did not work, and what changed

| First attempt | Problem | Change |
| --- | --- | --- |
| A real Asterisk in Docker placing test calls | Heaviest option, hard to verify without telecom knowledge | Simulators that send the real record formats over the real protocols |
| Simulating both FreeSWITCH and Asterisk, as the brief names both | Two ingest paths for the same data, nothing new to show | FreeSWITCH only. Asterisk is one ingest module away |
| Synthetic calls in Hebrew, English and Arabic | Arabic added a third copy of every script and nothing new | Hebrew and English |
| Job queue in Postgres, with workers asking for work on a timer | Workers poll, and react slowly | BullMQ on Redis: jobs are pushed, the call id is the job id, and a check every 5 minutes re-queues any missed call |
| One label per reason, such as "missing knowledge" | Says what kind of problem it is, not what to add | The model also names the specific gap, and code counts calls per gap |
| AI agent setups out of scope | Less complete | Added back lightly: agent profile on every call, a filter and a comparison panel |

## 5. Decision making

| Idea | Main reason | Result |
| --- | --- | --- |
| Call quality incident summaries | Mostly classic anomaly detection, and hard for me to judge without telecom background | Dropped |
| Post-call wrap-up, live agent tips, voicemail sorting | All depend on Hebrew and Arabic speech-to-text on phone audio | Dropped |
| Fraud detection | High value, but needs real calling patterns I do not have | Dropped |
| Asking questions about call data in plain language | No speech-to-text needed, but generic and not tied to the company's direction | Dropped |
| Phone menu builder, message sorting | Not tied to the AI agent launch | Not picked |
| A supervisor watching several live AI agents | Fits the launch, but live streams and alerts are too much for a prototype | Kept as a follow-up |
| **AI handoff insights** | Matches what Omnitelecom just launched, uses data that already exists, runs in batch so it is cheap and testable, and results can be checked against quotes. Risk: it depends on the quality of the bot's transcripts | **Chosen** |

### Decisions inside the feature

- **Insights on calls, not live help.** "Why does the AI fail" needs many calls, not one. Analysis after the call is cheaper, can use the full transcript and never delays a live call.
- **Transcripts from the AI agent, not from audio.** The agent already turns speech into text to talk to the caller. Reusing it avoids a second speech-to-text pass, the weakest part of any Hebrew voice pipeline.
- **A simulator instead of a real phone system.** A real FreeSWITCH with an AI agent needs SIP clients, audio and a bot. The simulator sends what FreeSWITCH sends (`mod_json_cdr` bodies over HTTP) and the parser is tested on that format, so connecting a real FreeSWITCH is configuration, not code.
- **FreeSWITCH only.** The brief names FreeSWITCH and Asterisk, and both do the same job here. FreeSWITCH sends each finished call as one HTTP request. Asterisk needs a live connection (its AMI event interface) that the app must log in to, keep open and reconnect, with several events per call to stitch together. Everything after ingest uses one call record, so adding Asterisk later is one ingest module.
- **BullMQ on Redis for jobs.** BullMQ is a job queue library that uses Redis. Workers get jobs pushed instead of polling, the call id is the job id so a call is never queued twice, and retries, backoff, crashed-worker recovery and the failed list come built in. Because a call and its job live in two systems, a check every 5 minutes re-queues any call that has a transcript but no insight.
- **The LLM labels, code counts.** The model picks a category, topic, turn and quote from fixed lists, plus a short phrase for the specific gap. Every dashboard number is counted in code, and the summary text is checked for numbers that are not in the counts.
- **Specific gaps, counted.** A category says what kind of problem it is, and the gap says what to fix ("Price of fiber with TV and a Wi-Fi extender"). The prompt asks for short, plain English phrases so the same gap gets the same words in every language, and code groups them ignoring case and spacing.
- **Quotes must be real.** An answer whose quote is not in the transcript is rejected. This is the main guard against made-up reasons, and every reason links to calls you can read.
- **Planned vs avoidable handoffs.** A handoff is planned when it is by design ("policy requires a human", "caller asked for a human") and avoidable when the AI failed. Mixing them hides the fixable part, so planned ones are marked and kept out of the fixes.
- **Switchable model.** Gemini, any OpenAI-compatible server (including a local Ollama) and offline rules sit behind one interface. The active one is chosen on the dashboard, and each insight records which model wrote it. Switching only changes new calls, so a Re-analyze button redoes the calls of the selected range with the active model, and the call list shows which model wrote each analysis. A new analysis replaces the old one only after it passes validation.
- **AI agent profiles.** Each call carries the profile of the agent that answered it (the `ai_agent` variable). Every panel filters by agent and one panel compares them, because a small model for home customers and a large one for business customers fail in different ways.
- **Hebrew and English calls.** Omnitelecom's AI agents speak Hebrew, so the synthetic calls are 70% Hebrew and 30% English. Quotes stay in the caller's language, while labels and gaps are in English so they can be counted.
- **Share bar, not a pie.** Lengths on one line are easier to compare than angles, and colors stay tied to the reason, not its rank.
- **Polling, not push.** The numbers change every few minutes, so polling every 2 minutes is simpler than WebSockets and pauses with the tab.

## 6. Prototype explanation

### What I built

- A FreeSWITCH simulator that posts call records in the real `mod_json_cdr` format, with `mod_callcenter` queue variables.
- A simulated AI voice agent that sends each transcript to the app, in Hebrew (70%) or English (30%), for a fictional internet provider, "NetLine". Two agent profiles answer the calls: `residential` (small model, 70% of traffic) and `business` (large model, 30%), each with its own weak spots.
- The app: ingest, storage in Postgres by call id, one BullMQ job (a job queue library that uses Redis) per unfinished call, the summary scheduler, the API and the dashboard.
- Workers that mask personal data, call the model, validate and save, with retries, a failed list, a Retry button and a "Re-analyze all failed" button. Any number of workers can run.
- Gemini, OpenAI-compatible and rule-based providers, switchable from the dashboard.
- `npm run test:accuracy` (accuracy against the known labels) and `npm run smoke` (checks a running stack).
- 280 tests: the parser on real-shaped samples, queue and store contracts on both the in-memory and the real Postgres and Redis versions, 3 workers on 50 jobs with each job run once, the API end to end, and the React components.

### Real versus simulated

| Part | Status |
| --- | --- |
| FreeSWITCH | **Simulated.** It sends the real format over the real protocol. No SIP, no audio |
| AI voice agent and its transcripts | **Simulated.** 20 scripted conversation templates with known labels. The AI knows what one plan costs but fails on combinations, stacked discounts, prorated bills and similar. Real calls are longer and messier |
| Calls, traffic, the company "NetLine" | **Synthetic.** Seeded, so the expected top reasons are known (prices of combinations, then refunds, then misunderstandings) |
| Ingest, parsing, storage, queue, workers, retries | **Real.** Run in Docker with Postgres, Redis and 3 workers: 1,263 calls analyzed exactly once (415, 430 and 418 per worker), and data survived a restart |
| LLM calls, Gemini | **Real.** Run live with `gemini-3.5-flash` on the synthetic calls, and it worked |
| LLM calls, OpenAI-compatible | **Real code.** Same interface as Gemini, covered by tests with fake responses |
| Default analysis | **Keyword rules (mock).** Written for the synthetic data, so its 100% accuracy score means nothing |
| Masking, validation, counting, summary number check, dashboard | **Real** |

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
  W -- masked transcript --> LLM[LLM provider]
  W -- validated insight --> PG
  UI[Manager's browser] -- polls every 2 min --> APP
```

### How it fits a real system

- **FreeSWITCH** already posts a JSON record per call with `mod_json_cdr`. Pointing its `url` at the app is a config change (the settings are in the [README](README.md#connecting-a-real-freeswitch)).
- **The AI agent service** already has the transcript, because it converts speech to text to hold the conversation. It needs one HTTP call at the end of its part (the format is in the same README section), and must set two call variables: `ai_outcome` (how its part ended: resolved, handoff or caller hang-up) and `ai_agent` (the agent profile).
- Inside tokomni, the same flow would read the platform's own call events instead of FreeSWITCH, and the dashboard would be a page in the product.

### Where it sits in the flow

Asynchronous and in batch. Nothing runs during the call. A call is analyzed seconds to minutes after it ends, and the summary is rewritten every few minutes. "Why does the AI fail" is answered by many calls, not one, and keeping the LLM out of the live call adds no delay and no risk to it.

### Scalability

- **App and workers:** the app is stateless, so several copies can run behind a load balancer, and a Postgres lock makes sure only one writes the summary. Workers scale out with `--scale worker=N`: BullMQ gives each job to one worker, and a crashed worker's job returns to the queue.
- **Cost:** one LLM call per unfinished call, so cost grows with the number of failed calls, not all calls. At high volume: sample, use a small model first and a larger one only when it is unsure.
- **Storage and tenants:** calls are indexed by start time, and each dashboard query reads one time window. Past millions of rows, daily pre-counted totals would replace counting row by row. For several customers, a tenant id on every row and job, and a queue rate limit per tenant.

### Privacy

Phone numbers, ids and emails are masked before the transcript leaves for the model, and the dashboard shows the same masked text. In production: per-tenant retention, a model hosted in the right region or on premises (the OpenAI-compatible provider also works with a local model), and access control on transcripts.

## 8. Validation

**Did it help the manager?** The share of calls the AI finishes on its own, for customers who use the dashboard vs those who do not, should rise after fixes ship. Avoidable handoffs per 100 calls and human minutes after handoff should fall. A new problem (for example a new price list) should show up as a top reason in hours, not weeks. At least one fix per customer per month should come from the "What to fix first" list, and managers should still use the dashboard weekly after the first month.

**Is the AI right?**

- Category accuracy per language and agent profile, on a sample of real calls labeled by humans, scored like `npm run test:accuracy`. Agreement between two human labelers shows how clear the categories are, and the model cannot beat it.
- Share of answers rejected by validation, and share labeled "other". A rise means the prompt or model is drifting, or the category list is missing something.
- Whether the manager agrees the top fix is the main cause, and how often the same gap gets different wording (which splits its count).

**Does it run?** Time from call end to insight, job failure rate, retries per job, LLM cost per analyzed call, queue length.

### Risks and failure cases

- **Wrong reasons.** A confident but wrong label sends the team to fix the wrong thing. Mitigations: the quote check, the "other" option, evidence on every row, human review of a sample.
- **Bad transcripts.** If the bot misheard the caller, the analysis inherits the error, and a "misunderstanding" may really be a speech-to-text error.
- **Languages.** Quality may be lower in Hebrew, in mixed Hebrew and English calls, and in languages the prototype did not simulate (Arabic and Russian are common in Israeli call centers). Accuracy must be reported per language.
- **Optimizing the number.** The share of calls the AI finishes can be raised by making the bot refuse to transfer. Read it together with repeat calls and customer satisfaction.
- **Privacy and consent.** Transcripts go to a third-party model unless a local one is used.
- **Synthetic data.** Everything here was tested on scripted calls. Real calls have small talk, interruptions, several problems in one call, and silence.

## 9. Reflection

### What I would do next

1. Run Gemini and a local model on the accuracy test, then on a few hundred real, human-labeled calls, and publish accuracy per language and agent.
2. Judge each failure against the agent's own setup (prompt, tools, knowledge base version), and compare bot versions before and after a fix.
3. Alerts when a reason grows fast, and a way for a person to correct a label, with corrections used as test data.
4. A Hebrew interface, since the users are Israeli managers.
5. Connect one real FreeSWITCH in a lab, end to end with a phone app and a simple bot.

### Limitations

- No real call, real phone system or real customer was involved. The model ran live only on the synthetic calls (Gemini `gemini-3.5-flash`).
- The 8 categories and 8 topics are fixed for an internet provider. Another business would need its own.
- One reason and one quote per call. A failure often builds up over several lines, and real calls sometimes fail for two reasons. With more time, the model would mark the whole stretch from the first bad line to the transfer, with a few quotes that are each still checked against the transcript.
- Gaps are counted by their exact wording (ignoring case and spacing). A real model will sometimes word the same gap two ways, which splits its count. With more time, similar gaps would be merged by a second model pass or by text embeddings.
- The dashboard has no login or tenants.
