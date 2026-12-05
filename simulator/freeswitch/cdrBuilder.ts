import type { SimCall } from '../types.js';

const stamp = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' ');
const micro = (sec: number) => `${sec}000000`;

function aiOutcome(call: SimCall): string {
  if (call.outcome === 'resolved') return 'resolved';
  if (call.outcome === 'abandoned_ai') return 'caller_hangup';
  return 'handoff';
}

/** Who sent the final BYE, seen from the caller's leg. */
function hangupDisposition(call: SimCall): string {
  if (call.outcome === 'resolved') return 'send_bye'; // the bot said goodbye and hung up
  if (call.outcome === 'handoff_answered') return 'send_bye'; // the agent ended the call
  return 'recv_bye'; // the caller hung up
}

/**
 * Builds the JSON mod_json_cdr writes for the caller's leg at hangup:
 * channel_data, variables (all strings) and callflow with microsecond times.
 */
export function buildFreeswitchCdr(call: SimCall): Record<string, unknown> {
  const variables: Record<string, string> = {
    direction: 'inbound',
    uuid: call.nativeId,
    call_uuid: call.nativeId,
    caller_id_name: call.callerNumber,
    caller_id_number: call.callerNumber,
    destination_number: call.destination,
    sip_from_user: call.callerNumber,
    ai_bot_version: call.botVersion,
    ai_outcome: aiOutcome(call),
    ai_agent: call.aiAgent.id,
    start_stamp: stamp(call.startedAt),
    answer_stamp: stamp(call.answeredAt),
    end_stamp: stamp(call.endedAt),
    start_epoch: String(call.startedAt),
    answer_epoch: String(call.answeredAt),
    end_epoch: String(call.endedAt),
    duration: String(call.endedAt - call.startedAt),
    billsec: String(call.endedAt - call.answeredAt),
    hangup_cause: 'NORMAL_CLEARING',
    hangup_cause_q850: '16',
    sip_hangup_disposition: hangupDisposition(call),
  };

  const applications = [
    { app_name: 'answer', app_data: '' },
    { app_name: 'audio_stream', app_data: 'wss://ai-agent.internal/stream' },
  ];

  if (call.queueJoinedAt !== null) {
    applications.push({ app_name: 'callcenter', app_data: `${call.queue}@default` });
    Object.assign(variables, {
      current_application: 'callcenter',
      cc_queue: `${call.queue}@default`,
      cc_member_session_uuid: call.nativeId,
      cc_queue_joined_epoch: String(call.queueJoinedAt),
    });
    if (call.agentAnsweredAt !== null && call.humanAgent) {
      Object.assign(variables, {
        cc_agent: `${call.humanAgent}@default`,
        cc_queue_answered_epoch: String(call.agentAnsweredAt),
        cc_queue_terminated_epoch: String(call.endedAt),
        cc_cause: 'Terminated',
      });
    } else {
      Object.assign(variables, {
        cc_queue_canceled_epoch: String(call.endedAt),
        cc_cause: 'Cancel',
      });
    }
  }

  return {
    'core-uuid': '5c1e9f44-2d0b-4f43-9d61-0e6f3b8a2c11',
    switchname: 'fs-sim-01',
    channel_data: { state: 'CS_REPORTING', state_number: '11', direction: 'inbound' },
    variables,
    app_log: { applications },
    callflow: [
      {
        dialplan: 'XML',
        profile_index: '1',
        extension: { name: 'ai_agent', number: call.destination },
        caller_profile: {
          username: call.callerNumber,
          caller_id_number: call.callerNumber,
          destination_number: call.destination,
          uuid: call.nativeId,
        },
        times: {
          created_time: micro(call.startedAt),
          answered_time: micro(call.answeredAt),
          transfer_time: call.queueJoinedAt !== null ? micro(call.queueJoinedAt) : '0',
          bridged_time: call.agentAnsweredAt !== null ? micro(call.agentAnsweredAt) : '0',
          hangup_time: micro(call.endedAt),
        },
      },
    ],
  };
}

export interface EncodedCdr {
  body: string;
  contentType: string;
}

/**
 * encode=true (form): `cdr=<urlencoded json>`, with encode-values=true so
 * every variable is URL-encoded too. encode=false (json): the JSON as is.
 */
export function encodeCdr(cdr: Record<string, unknown>, encoding: 'form' | 'json'): EncodedCdr {
  if (encoding === 'json') return { body: JSON.stringify(cdr), contentType: 'application/json' };
  const variables = Object.fromEntries(
    Object.entries((cdr.variables ?? {}) as Record<string, string>).map(([k, v]) => [k, encodeURIComponent(v)]),
  );
  return {
    body: `cdr=${encodeURIComponent(JSON.stringify({ ...cdr, variables }))}`,
    contentType: 'application/x-www-form-urlencoded',
  };
}
