import { describe, expect, it } from 'vitest';
import { transcriptPayloadSchema } from '../../server/ingest/transcriptSchema.js';
import { createRng } from '../../shared/scenarios/random.js';
import { buildTranscriptPayload } from '../../simulator/aiBot.js';
import { createSimCall, endingAt } from '../../simulator/callModel.js';

describe('AI bot transcript', () => {
  it('matches what the ingest endpoint accepts', () => {
    const rng = createRng(31);
    for (let i = 0; i < 100; i++) {
      const call = createSimCall({ pbx: i % 2 ? 'asterisk' : 'freeswitch', rng, startedAt: 1_764_936_000 });
      const parsed = transcriptPayloadSchema.safeParse(buildTranscriptPayload(call));
      expect(parsed.success).toBe(true);
    }
  });
});

describe('endingAt', () => {
  it('shifts the whole call so it ends at the given time', () => {
    const call = createSimCall({ pbx: 'freeswitch', rng: createRng(32), startedAt: 1000 });
    const moved = endingAt(call, 5000);
    expect(moved.endedAt).toBe(5000);
    expect(moved.endedAt - moved.startedAt).toBe(call.endedAt - call.startedAt);
  });
});
