import type { APIRoute } from "astro";
import { hashIp, sha256Hex } from "../../lib/crypto";
import {
  emptyResponse,
  getDb,
  getIpSalt,
  isUniqueConstraintError,
  jsonResponse,
  rejectDisallowedPostOrigin,
} from "../../lib/http";
import { computeRank, fetchTopScores } from "../../lib/scores";
import { clampLimit, parseScorePayload, validatePhysics } from "../../lib/validate";

export const prerender = false;

const SCORE_WINDOW_MS = 10 * 60 * 1000;
const MAX_SCORES_PER_WINDOW = 20;
const MAX_RUN_MS = 2 * 60 * 60 * 1000;

export const OPTIONS: APIRoute = async ({ request }) => emptyResponse(request, 204);

export const GET: APIRoute = async ({ request, locals, url }) => {
  const db = getDb(locals);
  if (!db) {
    return jsonResponse(request, { error: "Database unavailable" }, 500);
  }

  try {
    const limit = clampLimit(url.searchParams.get("limit"));
    const payload = await fetchTopScores(db, limit);
    return jsonResponse(request, payload, 200);
  } catch {
    return jsonResponse(request, { error: "Unable to load scores" }, 500);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const originReject = rejectDisallowedPostOrigin(request);
  if (originReject) return originReject;

  const db = getDb(locals);
  if (!db) {
    return jsonResponse(request, { error: "Database unavailable" }, 500);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { error: "Invalid JSON body" }, 400);
  }

  const parsed = parseScorePayload(body);
  if ("error" in parsed) {
    return jsonResponse(request, { error: parsed.error }, 400);
  }

  try {
    const now = Date.now();
    const ipHash = await hashIp(request, getIpSalt(locals));

    const recent = await db
      .prepare(
        `SELECT COUNT(*) AS count FROM scores WHERE ip_hash = ? AND created_at > ?`,
      )
      .bind(ipHash, now - SCORE_WINDOW_MS)
      .first<{ count: number }>();

    if (Number(recent?.count ?? 0) >= MAX_SCORES_PER_WINDOW) {
      return jsonResponse(request, { error: "Rate limit exceeded" }, 429);
    }

    const tokenHash = await sha256Hex(parsed.runToken);
    const run = await db
      .prepare(
        `SELECT token_hash, started_at, used, expires_at
         FROM runs
         WHERE token_hash = ?`,
      )
      .bind(tokenHash)
      .first<{
        token_hash: string;
        started_at: number;
        used: number;
        expires_at: number;
      }>();

    if (!run) {
      return jsonResponse(request, { error: "Invalid run token" }, 403);
    }
    if (run.used) {
      return jsonResponse(request, { error: "Run token already used" }, 409);
    }
    if (run.expires_at <= now) {
      return jsonResponse(request, { error: "Run token expired" }, 403);
    }

    const elapsedMs = now - run.started_at;
    if (elapsedMs < 500 || elapsedMs > MAX_RUN_MS) {
      return jsonResponse(request, { error: "Run duration is outside the allowed window" }, 400);
    }

    const physicsError = validatePhysics({
      elapsedMs,
      score: parsed.score,
      coins: parsed.coins,
      flans: parsed.flans,
    });
    if (physicsError) {
      return jsonResponse(request, { error: physicsError }, 400);
    }

    const consume = await db
      .prepare(
        `UPDATE runs
         SET used = 1
         WHERE token_hash = ? AND used = 0 AND expires_at > ?`,
      )
      .bind(tokenHash, now)
      .run();

    if (consume.meta.changes !== 1) {
      return jsonResponse(request, { error: "Run token already used" }, 409);
    }

    const createdAt = Date.now();
    let insertedId: number;
    try {
      const insert = await db
        .prepare(
          `INSERT INTO scores
             (name, score, coins, flans, duration_ms, run_token_hash, ip_hash, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          parsed.name,
          parsed.score,
          parsed.coins,
          parsed.flans,
          elapsedMs,
          tokenHash,
          ipHash,
          createdAt,
        )
        .run();
      insertedId = Number(insert.meta.last_row_id ?? 0);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return jsonResponse(request, { error: "Run token already used" }, 409);
      }
      throw error;
    }

    const rank = await computeRank(db, parsed.score, createdAt);
    const leaderboard = await fetchTopScores(db, 25);

    return jsonResponse(
      request,
      {
        entry: {
          id: insertedId,
          name: parsed.name,
          score: parsed.score,
          rank,
          createdAt,
        },
        scores: leaderboard.scores,
        total: leaderboard.total,
      },
      201,
    );
  } catch {
    return jsonResponse(request, { error: "Unable to submit score" }, 500);
  }
};
