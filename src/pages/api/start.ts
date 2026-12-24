import type { APIRoute } from "astro";
import { hashIp, randomRunToken, sha256Hex } from "../../lib/crypto";
import {
  emptyResponse,
  getDb,
  getIpSalt,
  jsonResponse,
  rejectDisallowedPostOrigin,
} from "../../lib/http";

export const prerender = false;

const START_WINDOW_MS = 10 * 60 * 1000;
const MAX_STARTS_PER_WINDOW = 60;
const RUN_TTL_MS = 2 * 60 * 60 * 1000;
const PRUNE_AFTER_MS = 24 * 60 * 60 * 1000;

export const OPTIONS: APIRoute = async ({ request }) => emptyResponse(request, 204);

export const POST: APIRoute = async ({ request, locals }) => {
  const originReject = rejectDisallowedPostOrigin(request);
  if (originReject) return originReject;

  const db = getDb(locals);
  if (!db) {
    return jsonResponse(request, { error: "Database unavailable" }, 500);
  }

  try {
    const now = Date.now();
    const ipHash = await hashIp(request, getIpSalt(locals));

    await db
      .prepare(`DELETE FROM runs WHERE started_at < ?`)
      .bind(now - PRUNE_AFTER_MS)
      .run();

    const recent = await db
      .prepare(
        `SELECT COUNT(*) AS count FROM runs WHERE ip_hash = ? AND started_at > ?`,
      )
      .bind(ipHash, now - START_WINDOW_MS)
      .first<{ count: number }>();

    if (Number(recent?.count ?? 0) >= MAX_STARTS_PER_WINDOW) {
      return jsonResponse(request, { error: "Rate limit exceeded" }, 429);
    }

    const runToken = randomRunToken();
    const tokenHash = await sha256Hex(runToken);

    await db
      .prepare(
        `INSERT INTO runs (token_hash, ip_hash, started_at, used, expires_at)
         VALUES (?, ?, ?, 0, ?)`,
      )
      .bind(tokenHash, ipHash, now, now + RUN_TTL_MS)
      .run();

    return jsonResponse(request, { runToken, startedAt: now }, 201);
  } catch {
    return jsonResponse(request, { error: "Unable to start run" }, 500);
  }
};
