import type { APIRoute } from "astro";
import { emptyResponse, getDb, jsonResponse } from "../../lib/http";

export const prerender = false;

export const OPTIONS: APIRoute = async ({ request }) => emptyResponse(request, 204);

export const GET: APIRoute = async ({ request, locals }) => {
  const db = getDb(locals);
  if (!db) {
    return jsonResponse(request, { ok: false, db: false }, 500);
  }

  try {
    await db.prepare("SELECT 1").first();
    return jsonResponse(request, { ok: true, db: true }, 200);
  } catch {
    return jsonResponse(request, { ok: false, db: false }, 500);
  }
};
