import { postWithRetry } from './http.js';
import type { SimCall } from './types.js';

export interface TranscriptSenderOptions {
  url: string;
  token: string;
}

/** The payload the AI agent service sends when its part of a call ends. */
export function buildTranscriptPayload(call: SimCall) {
  return {
    pbx: call.pbx,
    callId: call.nativeId,
    language: call.scenario.language,
    agentId: call.aiAgent.id,
    agentModel: call.aiAgent.model,
    botVersion: call.botVersion,
    turns: call.turns,
  };
}

export async function sendTranscript(call: SimCall, options: TranscriptSenderOptions): Promise<unknown> {
  return postWithRetry(options.url, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.token}` },
    body: JSON.stringify(buildTranscriptPayload(call)),
    retries: 3,
    delayMs: 2000,
  });
}
