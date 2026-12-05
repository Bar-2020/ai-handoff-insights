import { AI_AGENTS, type AiAgentProfile } from '../shared/scenarios/agents.js';
import { between, pickWeighted, type Rng } from '../shared/scenarios/random.js';
import { generateScenario } from '../shared/scenarios/scenarios.js';
import type { ScenarioTemplate } from '../shared/scenarios/types.js';
import type { CallOutcome, Pbx } from '../shared/types/call.types.js';
import type { SimCall, SimTurn } from './types.js';

export const BOT_VERSION = 'netline-bot-2026.11';
const HUMAN_AGENTS = ['1001', '1002', '1003', '1004', '1005', '1006'];
const HUMAN_ANSWER_RATE = 0.8;

/** Random hex built from the seeded generator, so runs are repeatable. */
function seededUuid(rng: Rng): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(rng() * 16).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

let asteriskSequence = 0;

function nativeIdFor(pbx: Pbx, startedAt: number, rng: Rng): string {
  if (pbx === 'freeswitch') return seededUuid(rng);
  // Asterisk UniqueID: "<epoch>.<channel sequence>"
  asteriskSequence += 1;
  return `${startedAt}.${asteriskSequence}`;
}

function israeliMobile(rng: Rng): string {
  return `05${between(rng, 0, 8)}${String(between(rng, 0, 9_999_999)).padStart(7, '0')}`;
}

/** Speaking time grows with text length, plus a pause before each reply. */
function timeTurns(turns: Array<{ speaker: SimTurn['speaker']; text: string }>, rng: Rng): SimTurn[] {
  let at = 0;
  return turns.map((turn, index) => {
    if (index > 0) at += 1 + Math.round(turn.text.length / 14) + between(rng, 0, 3);
    return { ...turn, atSec: at };
  });
}

export interface CreateCallOptions {
  pbx: Pbx;
  rng: Rng;
  /** Epoch seconds. */
  startedAt: number;
  weightOf?: (template: ScenarioTemplate) => number;
}

/** The agent's own weak spots on top of the base (or time-shifted) weights. */
function agentWeights(agent: AiAgentProfile, base: (template: ScenarioTemplate) => number) {
  return (template: ScenarioTemplate) => base(template) * (agent.weightFactor[template.category ?? 'resolved'] ?? 1);
}

export function createSimCall({ pbx, rng, startedAt, weightOf = (t) => t.weight }: CreateCallOptions): SimCall {
  const aiAgent = pickWeighted(rng, AI_AGENTS, (a) => a.trafficShare);
  const scenario = generateScenario(rng, agentWeights(aiAgent, weightOf));
  const turns = timeTurns(scenario.turns, rng);
  const answeredAt = startedAt + between(rng, 0, 2);
  const lastTurn = turns[turns.length - 1]?.atSec ?? 0;
  const aiEndedAt = answeredAt + lastTurn + between(rng, 2, 5);

  let outcome: CallOutcome = scenario.ending === 'resolved' ? 'resolved' : 'abandoned_ai';
  let queueJoinedAt: number | null = null;
  let agentAnsweredAt: number | null = null;
  let humanAgent: string | null = null;
  let endedAt = aiEndedAt;

  if (scenario.ending === 'handoff') {
    queueJoinedAt = aiEndedAt;
    if (rng() < HUMAN_ANSWER_RATE) {
      outcome = 'handoff_answered';
      humanAgent = HUMAN_AGENTS[between(rng, 0, HUMAN_AGENTS.length - 1)] ?? null;
      agentAnsweredAt = queueJoinedAt + between(rng, 8, 150);
      endedAt = agentAnsweredAt + between(rng, 60, 540);
    } else {
      outcome = 'handoff_abandoned';
      endedAt = queueJoinedAt + between(rng, 30, 240);
    }
  }

  return {
    pbx,
    nativeId: nativeIdFor(pbx, startedAt, rng),
    callerNumber: israeliMobile(rng),
    destination: '1700500500',
    scenario,
    outcome,
    turns,
    botVersion: BOT_VERSION,
    aiAgent,
    queue: 'support',
    humanAgent,
    startedAt,
    answeredAt,
    aiEndedAt,
    queueJoinedAt,
    agentAnsweredAt,
    endedAt,
  };
}

/** Moves every timestamp so the call ends at `endSec`. Used for live calls that "just ended". */
export function endingAt(call: SimCall, endSec: number): SimCall {
  const shift = endSec - call.endedAt;
  const move = (value: number | null) => (value === null ? null : value + shift);
  return {
    ...call,
    startedAt: call.startedAt + shift,
    answeredAt: call.answeredAt + shift,
    aiEndedAt: call.aiEndedAt + shift,
    queueJoinedAt: move(call.queueJoinedAt),
    agentAnsweredAt: move(call.agentAnsweredAt),
    endedAt: endSec,
  };
}

/**
 * Start times for past calls: more calls during the day than at night.
 * Returns epoch seconds, oldest first.
 */
export function backfillStartTimes(rng: Rng, nowSec: number, days: number, perDay: number): number[] {
  const hourWeights = [1, 1, 1, 1, 1, 2, 3, 6, 9, 10, 10, 10, 9, 10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  const totalWeight = hourWeights.reduce((a, b) => a + b, 0);
  const times: number[] = [];
  const startOfToday = Math.floor(nowSec / 86_400) * 86_400;
  // Whole calendar days are generated, then cut to exactly `days` back from now, so a "last N days" view holds them all.
  const oldest = nowSec - days * 86_400;
  for (let day = days; day >= 0; day--) {
    const dayStart = startOfToday - day * 86_400;
    hourWeights.forEach((weight, hour) => {
      const count = Math.round((perDay * weight) / totalWeight);
      for (let i = 0; i < count; i++) {
        const at = dayStart + hour * 3600 + between(rng, 0, 3599);
        if (at >= oldest && at < nowSec - 900) times.push(at);
      }
    });
  }
  return times.sort((a, b) => a - b);
}

/**
 * The story in the synthetic data: new fiber prices were published 3 days
 * ago but the bot's knowledge base was not updated, so those handoffs spike.
 */
export function weightsAt(atSec: number, nowSec: number): (template: ScenarioTemplate) => number {
  const recent = nowSec - atSec < 3 * 86_400;
  return (template) => (recent && template.id === 'fiber_prices_missing_knowledge' ? template.weight * 1.8 : template.weight);
}
