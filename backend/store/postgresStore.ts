import pg from 'pg';
import type { CallRecord, Transcript } from '../../shared/types/call.types.js';
import type { CallInsight } from '../../shared/types/insight.types.js';
import { SCHEMA_SQL } from './schema.js';
import type { PgRow, Store, StoredSummary, UpsertResult } from './types.js';

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value));

function toCall(row: PgRow): CallRecord {
  return {
    callId: String(row.call_id),
    pbx: row.pbx as CallRecord['pbx'],
    nativeId: String(row.native_id),
    startedAt: iso(row.started_at),
    endedAt: iso(row.ended_at),
    outcome: row.outcome as CallRecord['outcome'],
    aiSec: Number(row.ai_sec),
    queueWaitSec: Number(row.queue_wait_sec),
    humanTalkSec: Number(row.human_talk_sec),
    agentId: (row.agent_id as string | null) ?? null,
    raw: row.raw as Record<string, string>,
  };
}

function toTranscript(row: PgRow): Transcript {
  return {
    callId: String(row.call_id),
    pbx: row.pbx as Transcript['pbx'],
    nativeId: String(row.native_id),
    language: row.language as Transcript['language'],
    agentId: String(row.agent_id),
    agentModel: String(row.agent_model),
    botVersion: String(row.bot_version),
    turns: row.turns as Transcript['turns'],
  };
}

/** The values of one insight row, in the column order of the INSERT statements below. */
function insightValues(i: CallInsight): unknown[] {
  return [i.callId, i.language, i.category, i.topic, i.handoffType, i.failureTurn, i.evidenceQuote, i.detail, i.rootCause, i.suggestedFix, i.confidence, i.provider, i.model, i.analyzedAt];
}

function toInsight(row: PgRow): CallInsight {
  return {
    callId: String(row.call_id),
    language: row.language as CallInsight['language'],
    category: row.category as CallInsight['category'],
    topic: row.topic as CallInsight['topic'],
    handoffType: row.handoff_type as CallInsight['handoffType'],
    failureTurn: Number(row.failure_turn),
    evidenceQuote: String(row.evidence_quote),
    detail: String(row.detail ?? ''),
    rootCause: String(row.root_cause),
    suggestedFix: String(row.suggested_fix),
    confidence: Number(row.confidence),
    provider: String(row.provider),
    model: String(row.model),
    analyzedAt: iso(row.analyzed_at),
  };
}

/** Postgres is the system of record: calls, transcripts, insights, summaries and settings. */
export class PostgresStore implements Store {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 10 });
  }

  /** Applies the schema. Several app and worker copies may start together, so it runs under a lock. */
  async init(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock(hashtext('schema'))");
      await client.query(SCHEMA_SQL);
    } finally {
      await client.query("SELECT pg_advisory_unlock(hashtext('schema'))").catch(() => {});
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async upsertCall(call: CallRecord): Promise<UpsertResult> {
    const { rows } = await this.pool.query(
      `INSERT INTO calls (call_id, pbx, native_id, started_at, ended_at, outcome, ai_sec, queue_wait_sec, human_talk_sec, agent_id, raw)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (call_id) DO UPDATE SET
         started_at = EXCLUDED.started_at, ended_at = EXCLUDED.ended_at, outcome = EXCLUDED.outcome,
         ai_sec = EXCLUDED.ai_sec, queue_wait_sec = EXCLUDED.queue_wait_sec, human_talk_sec = EXCLUDED.human_talk_sec,
         agent_id = EXCLUDED.agent_id, raw = EXCLUDED.raw, updated_at = now()
       RETURNING (xmax = 0) AS created`,
      [call.callId, call.pbx, call.nativeId, call.startedAt, call.endedAt, call.outcome, call.aiSec, call.queueWaitSec, call.humanTalkSec, call.agentId, call.raw],
    );
    return { created: Boolean(rows[0]?.created) };
  }

  async upsertTranscript(t: Transcript): Promise<UpsertResult> {
    const { rows } = await this.pool.query(
      `INSERT INTO transcripts (call_id, pbx, native_id, language, agent_id, agent_model, bot_version, turns)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (call_id) DO UPDATE SET
         language = EXCLUDED.language, agent_id = EXCLUDED.agent_id, agent_model = EXCLUDED.agent_model,
         bot_version = EXCLUDED.bot_version, turns = EXCLUDED.turns, received_at = now()
       RETURNING (xmax = 0) AS created`,
      [t.callId, t.pbx, t.nativeId, t.language, t.agentId, t.agentModel, t.botVersion, JSON.stringify(t.turns)],
    );
    return { created: Boolean(rows[0]?.created) };
  }

  async getCall(callId: string): Promise<CallRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM calls WHERE call_id = $1', [callId]);
    return rows[0] ? toCall(rows[0]) : null;
  }

  async getTranscript(callId: string): Promise<Transcript | null> {
    const { rows } = await this.pool.query('SELECT * FROM transcripts WHERE call_id = $1', [callId]);
    return rows[0] ? toTranscript(rows[0]) : null;
  }

  async callsBetween(from: Date, to: Date): Promise<CallRecord[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM calls WHERE started_at >= $1 AND started_at < $2 ORDER BY started_at',
      [from, to],
    );
    return rows.map(toCall);
  }

  async agentModels(): Promise<Record<string, string>> {
    const { rows } = await this.pool.query(
      'SELECT DISTINCT ON (agent_id) agent_id, agent_model FROM transcripts ORDER BY agent_id, received_at DESC',
    );
    return Object.fromEntries(rows.map((row) => [row.agent_id, row.agent_model]));
  }

  async callsAwaitingAnalysis(limit: number, afterCallId = ''): Promise<string[]> {
    // Keyset paging on the primary key, so each page is an index range scan.
    const { rows } = await this.pool.query(
      `SELECT c.call_id FROM calls c
       JOIN transcripts t ON t.call_id = c.call_id
       LEFT JOIN insights i ON i.call_id = c.call_id
       WHERE c.outcome <> 'resolved' AND i.call_id IS NULL AND c.call_id > $2
       ORDER BY c.call_id LIMIT $1`,
      [limit, afterCallId],
    );
    return rows.map((row) => String(row.call_id));
  }

  async saveInsight(i: CallInsight): Promise<UpsertResult> {
    const { rowCount } = await this.pool.query(
      `INSERT INTO insights (call_id, language, category, topic, handoff_type, failure_turn, evidence_quote,
         detail, root_cause, suggested_fix, confidence, provider, model, analyzed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (call_id) DO NOTHING`,
      insightValues(i),
    );
    return { created: rowCount === 1 };
  }

  async replaceInsight(i: CallInsight): Promise<void> {
    await this.pool.query(
      `INSERT INTO insights (call_id, language, category, topic, handoff_type, failure_turn, evidence_quote,
         detail, root_cause, suggested_fix, confidence, provider, model, analyzed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (call_id) DO UPDATE SET
         language = EXCLUDED.language, category = EXCLUDED.category, topic = EXCLUDED.topic,
         handoff_type = EXCLUDED.handoff_type, failure_turn = EXCLUDED.failure_turn,
         evidence_quote = EXCLUDED.evidence_quote, detail = EXCLUDED.detail, root_cause = EXCLUDED.root_cause,
         suggested_fix = EXCLUDED.suggested_fix, confidence = EXCLUDED.confidence, provider = EXCLUDED.provider,
         model = EXCLUDED.model, analyzed_at = EXCLUDED.analyzed_at`,
      insightValues(i),
    );
  }

  async getInsight(callId: string): Promise<CallInsight | null> {
    const { rows } = await this.pool.query('SELECT * FROM insights WHERE call_id = $1', [callId]);
    return rows[0] ? toInsight(rows[0]) : null;
  }

  async insightsBetween(from: Date, to: Date): Promise<CallInsight[]> {
    const { rows } = await this.pool.query(
      `SELECT i.* FROM insights i JOIN calls c ON c.call_id = i.call_id
       WHERE c.started_at >= $1 AND c.started_at < $2 ORDER BY c.started_at`,
      [from, to],
    );
    return rows.map(toInsight);
  }

  async getSummary(key: string): Promise<StoredSummary | null> {
    const { rows } = await this.pool.query('SELECT body FROM summaries WHERE key = $1', [key]);
    return (rows[0]?.body as StoredSummary | undefined) ?? null;
  }

  async saveSummary(key: string, summary: StoredSummary): Promise<void> {
    await this.pool.query(
      `INSERT INTO summaries (key, body, generated_at) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET body = EXCLUDED.body, generated_at = EXCLUDED.generated_at`,
      [key, summary, summary.generatedAt],
    );
  }

  async getSetting(key: string): Promise<string | null> {
    const { rows } = await this.pool.query('SELECT value FROM settings WHERE key = $1', [key]);
    return (rows[0]?.value as string | undefined) ?? null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, value],
    );
  }

  /** Session-level advisory lock: held by one connection, released when fn ends. */
  async withLock<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
    const client = await this.pool.connect();
    try {
      const { rows } = await client.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [name]);
      if (!rows[0]?.ok) return null;
      try {
        return await fn();
      } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [name]);
      }
    } finally {
      client.release();
    }
  }

  /** Test helper: empties every table. */
  async truncateAll(): Promise<void> {
    await this.pool.query('TRUNCATE insights, calls, transcripts, summaries, settings');
  }
}
