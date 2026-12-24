const CONTROL_OR_INVISIBLE =
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;

  const cleaned = raw
    .replace(CONTROL_OR_INVISIBLE, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 1 || cleaned.length > 20) return null;
  return cleaned;
}

export function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export interface ScorePayload {
  runToken: string;
  name: string;
  score: number;
  coins: number;
  flans: number;
}

export function parseScorePayload(body: unknown): ScorePayload | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Invalid JSON body" };
  }

  const record = body as Record<string, unknown>;
  const runToken = typeof record.runToken === "string" ? record.runToken.trim() : "";
  if (!runToken) return { error: "Missing runToken" };

  const name = sanitizeName(record.name);
  if (!name) return { error: "Invalid name" };

  if (
    !isNonNegativeInt(record.score) ||
    !isNonNegativeInt(record.coins) ||
    !isNonNegativeInt(record.flans)
  ) {
    return { error: "score, coins, and flans must be non-negative integers" };
  }

  if (record.score > 250000) {
    return { error: "Score exceeds maximum" };
  }

  return {
    runToken,
    name,
    score: record.score,
    coins: record.coins,
    flans: record.flans,
  };
}

export function validatePhysics(opts: {
  elapsedMs: number;
  score: number;
  coins: number;
  flans: number;
}): string | null {
  const { elapsedMs, score, coins, flans } = opts;

  if (elapsedMs < 500 || elapsedMs > 2 * 60 * 60 * 1000) {
    return "Run duration is outside the allowed window";
  }

  const elapsedSec = elapsedMs / 1000;
  const maxDistScore = Math.ceil((1450 * (elapsedSec + 2.0)) / 12);
  const maxSpawns = Math.ceil((elapsedSec + 2.0) / 1.1) + 2;

  if (coins > maxSpawns * 3 || flans > maxSpawns || coins + flans > maxSpawns * 3) {
    return "Collectible counts exceed plausible spawn limits";
  }

  const collectibleScore = coins * 10 + flans * 50;
  if (score < collectibleScore) {
    return "Score is lower than collectible points";
  }
  if (score > maxDistScore + collectibleScore + 25) {
    return "Score exceeds plausible physics bounds";
  }

  return null;
}

export function clampLimit(raw: string | null): number {
  if (raw === null || raw === "") return 25;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed)) return 25;
  return Math.min(100, Math.max(1, parsed));
}
