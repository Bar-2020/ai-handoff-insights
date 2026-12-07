import { describe, expect, it } from 'vitest';
import { mapFreeswitchCdr, readFreeswitchBody } from '../../backend/ingest/freeswitchCdr.js';
import { createRng } from '../../shared/scenarios/random.js';
import { createSimCall } from '../callModel.js';
import { buildFreeswitchCdr, encodeCdr } from './cdrBuilder.js';

describe('FreeSWITCH simulator output', () => {
  it('parses back into the same call, in both encodings', () => {
    const rng = createRng(11);
    for (let i = 0; i < 200; i++) {
      const sim = createSimCall({ rng, startedAt: 1_764_936_000 + i * 60 });
      for (const encoding of ['form', 'json'] as const) {
        const { body } = encodeCdr(buildFreeswitchCdr(sim), encoding);
        const result = mapFreeswitchCdr(readFreeswitchBody(body));
        if (!result.ok) throw new Error(result.reason);
        const call = result.value;
        expect(call.nativeId).toBe(sim.nativeId);
        expect(call.outcome).toBe(sim.outcome);
        expect(call.agentId).toBe(sim.aiAgent.id);
        expect(call.aiSec).toBe(sim.aiEndedAt - sim.answeredAt);
        expect(call.startedAt).toBe(new Date(sim.startedAt * 1000).toISOString());
      }
    }
  });
});
