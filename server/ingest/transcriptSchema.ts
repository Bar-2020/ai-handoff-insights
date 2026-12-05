import { z } from 'zod';
import type { Transcript } from '../../shared/types/call.types.js';

/** What the AI agent service POSTs when the bot's part of a call ends. */
export const transcriptPayloadSchema = z.object({
  pbx: z.enum(['freeswitch', 'asterisk']),
  /** FreeSWITCH channel uuid or Asterisk UniqueID. */
  callId: z.string().min(1).max(128),
  language: z.enum(['he', 'en', 'ar']),
  agentId: z.string().min(1).max(64).default('unknown'),
  agentModel: z.string().max(128).default('unknown'),
  botVersion: z.string().max(64).default('unknown'),
  turns: z
    .array(
      z.object({
        speaker: z.enum(['bot', 'caller']),
        text: z.string().max(4000),
        atSec: z.number().min(0),
      }),
    )
    .min(1)
    .max(500),
});

export type TranscriptPayload = z.infer<typeof transcriptPayloadSchema>;

export function toTranscript(payload: TranscriptPayload): Transcript {
  return {
    callId: `${payload.pbx}:${payload.callId}`,
    pbx: payload.pbx,
    nativeId: payload.callId,
    language: payload.language,
    agentId: payload.agentId,
    agentModel: payload.agentModel,
    botVersion: payload.botVersion,
    turns: payload.turns.map((turn, index) => ({ index, ...turn })),
  };
}
