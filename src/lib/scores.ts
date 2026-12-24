export interface PublicScore {
  rank: number;
  name: string;
  score: number;
  createdAt: number;
}

interface ScoreRow {
  id: number;
  name: string;
  score: number;
  created_at: number;
}

export async function fetchTopScores(
  db: D1Database,
  limit: number,
): Promise<{ scores: PublicScore[]; total: number }> {
  const [{ results }, totalRow] = await Promise.all([
    db
      .prepare(
        `SELECT id, name, score, created_at
         FROM scores
         ORDER BY score DESC, created_at ASC
         LIMIT ?`,
      )
      .bind(limit)
      .all<ScoreRow>(),
    db.prepare(`SELECT COUNT(*) AS total FROM scores`).first<{ total: number }>(),
  ]);

  const scores = (results ?? []).map((row, index) => ({
    rank: index + 1,
    name: row.name,
    score: row.score,
    createdAt: row.created_at,
  }));

  return { scores, total: Number(totalRow?.total ?? 0) };
}

export async function computeRank(
  db: D1Database,
  score: number,
  createdAt: number,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS better
       FROM scores
       WHERE score > ? OR (score = ? AND created_at < ?)`,
    )
    .bind(score, score, createdAt)
    .first<{ better: number }>();

  return Number(row?.better ?? 0) + 1;
}
