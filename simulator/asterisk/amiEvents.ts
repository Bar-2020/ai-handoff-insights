import type { AmiMessage } from '../../shared/ami/types.js';
import type { SimCall } from '../types.js';

const cdrTime = (sec: number | null) => (sec === null ? '' : new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' '));

function aiOutcome(call: SimCall): string {
  if (call.outcome === 'resolved') return 'resolved';
  if (call.outcome === 'abandoned_ai') return 'caller_hangup';
  return 'handoff';
}

/**
 * The AMI events Asterisk would emit for this call, in order:
 * queue events from app_queue (class "agent"), then the Cdr from cdr_manager (class "cdr").
 */
export function buildAmiEvents(call: SimCall): AmiMessage[] {
  const callerChannel = `PJSIP/trunk-${call.nativeId.split('.')[1]?.padStart(8, '0') ?? '00000000'}`;
  const agentChannel = call.humanAgent ? `PJSIP/agent${call.humanAgent}-${call.nativeId.split('.')[1] ?? '0'}` : '';
  const channelFields = {
    Channel: callerChannel,
    CallerIDNum: call.callerNumber,
    CallerIDName: call.callerNumber,
    Uniqueid: call.nativeId,
    Linkedid: call.nativeId,
  };
  const events: AmiMessage[] = [];

  if (call.queueJoinedAt !== null) {
    events.push({
      Event: 'QueueCallerJoin',
      Privilege: 'agent,all',
      ...channelFields,
      Language: call.scenario.language,
      Context: 'ai-handoff',
      Queue: call.queue,
      Position: '1',
      Count: '1',
    });
    if (call.agentAnsweredAt !== null && call.humanAgent) {
      const agentFields = {
        DestChannel: agentChannel,
        Queue: call.queue,
        MemberName: `Agent ${call.humanAgent}`,
        Interface: `PJSIP/agent${call.humanAgent}`,
        HoldTime: String(call.agentAnsweredAt - call.queueJoinedAt),
      };
      events.push({ Event: 'AgentConnect', Privilege: 'agent,all', ...channelFields, ...agentFields, RingTime: '3' });
      events.push({
        Event: 'AgentComplete',
        Privilege: 'agent,all',
        ...channelFields,
        ...agentFields,
        TalkTime: String(call.endedAt - call.agentAnsweredAt),
        Reason: 'agent',
      });
    } else {
      events.push({
        Event: 'QueueCallerAbandon',
        Privilege: 'agent,all',
        ...channelFields,
        Queue: call.queue,
        Position: '1',
        OriginalPosition: '1',
        HoldTime: String(call.endedAt - call.queueJoinedAt),
      });
    }
  }

  const handedOff = call.queueJoinedAt !== null;
  events.push({
    Event: 'Cdr',
    Privilege: 'cdr,all',
    AccountCode: '',
    Source: call.callerNumber,
    Destination: 's',
    DestinationContext: handedOff ? 'ai-handoff' : 'ai-agent',
    CallerID: `"${call.callerNumber}" <${call.callerNumber}>`,
    Channel: callerChannel,
    DestinationChannel: agentChannel,
    LastApplication: handedOff ? 'Queue' : 'Stasis',
    LastData: handedOff ? `${call.queue},t` : 'ai-agent',
    StartTime: cdrTime(call.startedAt),
    AnswerTime: cdrTime(call.answeredAt),
    EndTime: cdrTime(call.endedAt),
    Duration: String(call.endedAt - call.startedAt),
    BillableSeconds: String(call.endedAt - call.answeredAt),
    Disposition: 'ANSWERED',
    AMAFlags: 'DOCUMENTATION',
    UniqueID: call.nativeId,
    UserField: `ai_outcome=${aiOutcome(call)};agent=${call.aiAgent.id};bot=${call.botVersion}`,
  });

  return events;
}
