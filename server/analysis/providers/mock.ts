import { FILLERS } from '../../../shared/scenarios/templates.js';
import { CATEGORY_LABELS, TOPIC_LABELS } from '../../../shared/taxonomy.js';
import type { TranscriptTurn } from '../../../shared/types/call.types.js';
import type { FailureCategory, InsightDraft, Topic } from '../../../shared/types/insight.types.js';
import { withDetails } from '../summary.js';
import type { AnalyzeInput, SummaryDraft, SummaryInput } from '../types.js';
import type { InsightProvider } from './types.js';

/** Phrases in Hebrew, English and Arabic. Tuned to the synthetic scenarios; real calls need an LLM. */
const BOT_PHRASES: Array<[FailureCategory, string[]]> = [
  ['policy_required', ['must be handled by a representative', 'מטופל על ידי נציג בלבד', 'من قبل ممثل خدمة فقط']],
  ['missing_action', ['not able to', "can't book", 'אין לי אפשרות', 'لا أستطيع']],
  ['missing_knowledge', ["don't have", 'אין לי', 'ليست لدي']],
];
const MISUNDERSTOOD = ["no, i don't want", "that's not what i", 'לא, אני לא רוצה', 'لا، لا أريد'];
const UPSET = ['sick of', 'not explaining this', 'נמאס', 'سئمت'];
const ASKS_FOR_HUMAN = ['representative', 'human', 'person', 'נציג', 'בן אדם', 'ممثل', 'موظف', 'شخص'];

const TOPIC_PHRASES: Array<[Topic, string[]]> = [
  ['moving_address', ['moving', 'עובר', 'سأنتقل']],
  ['cancellation', ['cancel my', 'לבטל', 'إلغاء']],
  ['technician_appointment', ['technician', 'טכנאי', 'فني']],
  ['billing_refund', ['charged', 'refund', 'bill', 'חויבתי', 'מחייבים', 'חשבון', 'החזר', 'خصم', 'فاتورتي', 'استرداد']],
  ['fiber_prices', ['fiber plan', 'price', 'חבילת הסיבים', 'מחיר', 'باقة الألياف', 'سعر']],
  ['router_setup', ['router', 'wi-fi', 'ראוטר', 'וויי פיי', 'الراوتر', 'الواي فاي']],
  ['internet_outage', ['internet', 'outage', 'האינטרנט', 'תקלה', 'الإنترنت', 'عطل']],
];

const FIXES: Partial<Record<`${FailureCategory}/${Topic}`, string>> = {
  'missing_knowledge/fiber_prices': "Add the current fiber price list to the agent's knowledge base.",
  'missing_knowledge/moving_address': 'Give the agent the fiber coverage map by city.',
  'missing_action/billing_refund': 'Give the agent a refund tool for duplicate charges, with a spending limit.',
  'missing_action/technician_appointment': 'Connect the agent to the technician booking calendar.',
  'misunderstanding/router_setup': 'Add router fault examples, like a red or blinking light, to the intent examples.',
  'loop_stuck/internet_outage': 'Detect a repeated answer and move to the next troubleshooting step or hand off.',
  'loop_stuck/router_setup': 'Detect a repeated answer and move to the next setup step or hand off.',
  'policy_required/cancellation': 'Keep this handoff, but collect the reason first so the agent starts informed.',
};

/** The specific gap, in English. {speed} and {city} are read from the call. */
const DETAILS: Partial<Record<`${FailureCategory}/${Topic}`, string>> = {
  'missing_knowledge/fiber_prices': 'Price of the {speed} fiber plan',
  'missing_knowledge/moving_address': 'Fiber coverage in {city}',
  'missing_action/billing_refund': 'Refund a duplicate charge',
  'missing_action/technician_appointment': 'Book a technician visit',
  'misunderstanding/router_setup': 'Took a router fault for a request to buy a new router',
  'loop_stuck/internet_outage': 'Repeated "restart the router" after the caller had done it',
  'loop_stuck/router_setup': 'Repeated "check the power light" instead of the next setup step',
  'policy_required/cancellation': 'Cancellation needs a representative',
  'customer_requested_human/moving_address': 'Wanted a person to move the service',
  'emotional_complaint/billing_refund': 'Overcharged again',
  'other/other': 'Legal notice about the contract',
};

/** Finds a filler value (in any language) in the call and returns its English form. */
function englishValue(kind: 'speed' | 'city', text: string): string | null {
  const values = FILLERS[kind];
  for (const language of ['he', 'ar', 'en'] as const) {
    const index = values[language].findIndex((value) => text.includes(value));
    if (index >= 0) return values.en[index] ?? null;
  }
  return null;
}

function detailFor(category: FailureCategory, topic: Topic, turns: TranscriptTurn[]): string {
  const template = DETAILS[`${category}/${topic}`] ?? `${CATEGORY_LABELS[category]}: ${TOPIC_LABELS[topic].toLowerCase()}`;
  const callerText = turns.filter((t) => t.speaker === 'caller').map((t) => t.text).join(' ');
  return template
    .replace('{speed}', englishValue('speed', callerText) ?? 'requested')
    .replace('{city}', englishValue('city', callerText) ?? 'the new area');
}

const has = (text: string, phrases: string[]) => phrases.some((p) => text.toLowerCase().includes(p.toLowerCase()));

function findTopic(turns: TranscriptTurn[]): Topic {
  const firstCaller = turns.find((t) => t.speaker === 'caller')?.text ?? '';
  return TOPIC_PHRASES.find(([, phrases]) => has(firstCaller, phrases))?.[0] ?? 'other';
}

function findFailure(turns: TranscriptTurn[]): { category: FailureCategory; turn: TranscriptTurn } | null {
  const botTurns = turns.filter((t) => t.speaker === 'bot' && t.index > 0);
  const repeated = botTurns.find((t, i) => botTurns.slice(0, i).some((earlier) => earlier.text === t.text));
  if (repeated) return { category: 'loop_stuck', turn: repeated };

  for (const turn of turns) {
    if (turn.speaker !== 'caller' || !has(turn.text, MISUNDERSTOOD)) continue;
    const previousBot = [...turns].reverse().find((t) => t.speaker === 'bot' && t.index < turn.index);
    if (previousBot) return { category: 'misunderstanding', turn: previousBot };
  }

  const upset = turns.find((t) => t.speaker === 'caller' && has(t.text, UPSET));
  if (upset) return { category: 'emotional_complaint', turn: upset };

  for (const [category, phrases] of BOT_PHRASES) {
    const turn = botTurns.find((t) => has(t.text, phrases));
    if (turn) return { category, turn };
  }

  const firstCaller = turns.find((t) => t.speaker === 'caller');
  if (firstCaller && has(firstCaller.text, ASKS_FOR_HUMAN)) return { category: 'customer_requested_human', turn: firstCaller };
  return null;
}

function analyze(input: AnalyzeInput): InsightDraft {
  const topic = findTopic(input.turns);
  const failure = findFailure(input.turns);
  const turn = failure?.turn ?? input.turns[input.turns.length - 1]!;
  const category = failure?.category ?? 'other';
  const topicName = TOPIC_LABELS[topic].toLowerCase();
  return {
    category,
    topic,
    failureTurn: turn.index,
    evidenceQuote: turn.text.slice(0, 300),
    detail: detailFor(category, topic, input.turns),
    rootCause: `${CATEGORY_LABELS[category]} on ${topicName}.`,
    suggestedFix: FIXES[`${category}/${topic}`] ?? `Review ${topicName} calls marked "${CATEGORY_LABELS[category].toLowerCase()}".`,
    confidence: failure ? 0.8 : 0.3,
  };
}

function summarize(input: SummaryInput): SummaryDraft {
  const top = input.groups[0];
  return {
    headline: top
      ? `${CATEGORY_LABELS[top.category]} on ${TOPIC_LABELS[top.topic].toLowerCase()} is the biggest reason calls reach a human.`
      : 'No calls to summarize yet.',
    fixes: input.groups.slice(0, 5).map((group) => ({
      category: group.category,
      topic: group.topic,
      title: `${CATEGORY_LABELS[group.category]}: ${TOPIC_LABELS[group.topic]}`,
      action: withDetails(group.fixIdeas[0] ?? FIXES[`${group.category}/${group.topic}`] ?? 'Review these calls.', group.details),
    })),
  };
}

/** Offline provider: keyword rules in three languages. No key, no network, deterministic. */
export class MockProvider implements InsightProvider {
  readonly id = 'mock';
  readonly label = 'Mock (offline rules)';
  readonly model = 'rules-v1';

  isConfigured(): boolean {
    return true;
  }

  async analyzeCall(input: AnalyzeInput): Promise<unknown> {
    return analyze(input);
  }

  async summarize(input: SummaryInput): Promise<unknown> {
    return summarize(input);
  }
}
