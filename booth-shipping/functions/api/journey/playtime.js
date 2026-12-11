import { json, badRequest } from '../../_lib.js';
import { cleanCode, ensureJourneys, readJson } from '../../_journey.js';

const RETENTION_MS = 60 * 864e5;

// Same bearer code as progress saves. This endpoint does not return student
// names, duration or progress. A duplicate or older checkpoint is a no-op.
export async function onRequestPost({ request, env }) {
  const { body, error } = await readJson(request);
  if (error) return error;
  const code = cleanCode(body?.code);
  if (!code) return badRequest('Invalid journey code.');
  const { sessionId, startedAt, endedAt } = body;
  const now = Date.now();
  if (typeof sessionId !== 'string' || !/^[a-f0-9]{32}$/.test(sessionId)
      || !Number.isSafeInteger(startedAt) || !Number.isSafeInteger(endedAt)
      || startedAt < 0 || endedAt <= startedAt || startedAt >= now) {
    return badRequest('Invalid play-time checkpoint.');
  }
  if (endedAt < now - RETENTION_MS) return badRequest('Play-time checkpoint expired.', 410);
  const end = Math.min(endedAt, now);
  await ensureJourneys(env.DB);
  const [saved] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO journey_play_sessions (code, session_id, started_ms, ended_ms)
      SELECT code, ?1, MAX(?2, CAST(strftime('%s', created_at) AS INTEGER) * 1000), ?3
      FROM journeys WHERE code = ?4 AND ?3 > MAX(?2, CAST(strftime('%s', created_at) AS INTEGER) * 1000)
      ON CONFLICT(code, session_id) DO UPDATE SET ended_ms = excluded.ended_ms
      WHERE started_ms = excluded.started_ms AND ended_ms < excluded.ended_ms`)
      .bind(sessionId, startedAt, end, code),
    env.DB.prepare(`UPDATE journeys SET updated_at = MAX(updated_at, datetime(?1 / 1000, 'unixepoch'))
      WHERE code = ?2 AND EXISTS (
        SELECT 1 FROM journey_play_sessions WHERE code = ?2 AND session_id = ?3 AND ended_ms = ?1
      )`).bind(end, code, sessionId),
  ]);
  if (!saved.meta.changes) {
    const existing = await env.DB.prepare('SELECT 1 AS ok FROM journeys WHERE code = ?').bind(code).first();
    if (!existing) return badRequest('This journey is no longer available.', 410);
  }
  return json({ ok: true });
}
