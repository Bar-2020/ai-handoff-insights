import { readFileSync } from 'node:fs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_TOKEN, createTestApp } from '../testing/app.js';

const fixture = (name: string) => readFileSync(new URL(`../testing/fixtures/${name}`, import.meta.url), 'utf8');
const basic = `Basic ${Buffer.from(`freeswitch:${TEST_TOKEN}`).toString('base64')}`;
const CALL_ID = 'freeswitch:7f3c2a10-8b1e-4c55-9a0d-2f6e4b1c9d07';

describe('POST /ingest/freeswitch/cdr', () => {
  it('accepts the form body with Basic auth, like mod_json_cdr sends it', async () => {
    const { app, store } = createTestApp();
    const res = await request(app)
      .post('/ingest/freeswitch/cdr')
      .set('Authorization', basic)
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send(fixture('freeswitch-cdr.form.txt'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ callId: CALL_ID, created: true, queued: false });
    expect((await store.getCall(CALL_ID))?.outcome).toBe('handoff_answered');
  });

  it('accepts raw JSON and is idempotent', async () => {
    const { app } = createTestApp();
    const send = () =>
      request(app)
        .post('/ingest/freeswitch/cdr')
        .set('Authorization', basic)
        .set('Content-Type', 'application/json')
        .send(fixture('freeswitch-cdr.json'));
    expect((await send()).body.created).toBe(true);
    expect((await send()).body.created).toBe(false);
  });

  it('rejects a wrong token', async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post('/ingest/freeswitch/cdr')
      .set('Authorization', 'Bearer wrong')
      .send(fixture('freeswitch-cdr.json'));
    expect(res.status).toBe(401);
  });

  it('rejects an unreadable body', async () => {
    const { app } = createTestApp();
    const res = await request(app).post('/ingest/freeswitch/cdr').set('Authorization', basic).send('cdr=%7Bbroken');
    expect(res.status).toBe(400);
  });
});

describe('POST /ingest/transcripts', () => {
  const payload = {
    pbx: 'freeswitch',
    callId: '2f1c9a4e-7b1d-4c2a-9e0f-5d6b7a8c9d0e',
    language: 'he',
    botVersion: 'netline-bot-2026.11',
    turns: [
      { speaker: 'bot', text: 'שלום, איך אפשר לעזור?', atSec: 0 },
      { speaker: 'caller', text: 'כמה עולה חבילת הסיבים?', atSec: 3.5 },
    ],
  };

  it('stores the transcript under the PBX call id', async () => {
    const { app, store } = createTestApp();
    const res = await request(app).post('/ingest/transcripts').set('Authorization', `Bearer ${TEST_TOKEN}`).send(payload);
    expect(res.body).toEqual({ callId: 'freeswitch:2f1c9a4e-7b1d-4c2a-9e0f-5d6b7a8c9d0e', created: true, queued: false });
    const transcript = await store.getTranscript('freeswitch:2f1c9a4e-7b1d-4c2a-9e0f-5d6b7a8c9d0e');
    expect(transcript?.turns[1]).toMatchObject({ index: 1, speaker: 'caller' });
  });

  it('rejects an invalid payload', async () => {
    const { app } = createTestApp();
    const res = await request(app)
      .post('/ingest/transcripts')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ ...payload, language: 'fr' });
    expect(res.status).toBe(400);
  });
});
