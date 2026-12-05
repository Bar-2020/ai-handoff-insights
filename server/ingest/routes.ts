import express, { Router } from 'express';
import type { Ingest } from '../jobs/enqueue.js';
import { requireIngestToken } from './auth.js';
import { mapFreeswitchCdr, readFreeswitchBody } from './freeswitchCdr.js';
import { toTranscript, transcriptPayloadSchema } from './transcriptSchema.js';

export function ingestRoutes(ingest: Ingest, ingestToken: string): Router {
  const router = Router();
  router.use(requireIngestToken(ingestToken));

  // mod_json_cdr: one POST per call leg at hangup. Any non-2xx makes FreeSWITCH retry.
  router.post('/freeswitch/cdr', express.text({ type: () => true, limit: '1mb' }), async (req, res) => {
    let cdr;
    try {
      cdr = readFreeswitchBody(req.body);
    } catch (error) {
      res.status(400).json({ error: `unreadable CDR: ${(error as Error).message}` });
      return;
    }
    const mapped = mapFreeswitchCdr(cdr);
    if (!mapped.ok) {
      res.json({ ignored: mapped.reason });
      return;
    }
    const { created, queued } = await ingest.call(mapped.value);
    res.json({ callId: mapped.value.callId, created, queued });
  });

  router.post('/transcripts', express.json({ limit: '1mb' }), async (req, res) => {
    const parsed = transcriptPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'invalid transcript', issues: parsed.error.issues });
      return;
    }
    const transcript = toTranscript(parsed.data);
    const { created, queued } = await ingest.transcript(transcript);
    res.json({ callId: transcript.callId, created, queued });
  });

  return router;
}
