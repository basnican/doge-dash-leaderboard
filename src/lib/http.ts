const ALLOWED_ORIGINS = new Set([
  "https://www.minitechbits.com",
  "https://minitechbits.com",
  "https://minitechbitsnews.webflow.io",
]);

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
} as const;

export function isAllowedOrigin(origin: string, requestUrl: string): boolean {
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (LOCAL_ORIGIN.test(origin)) return true;

  try {
    return origin === new URL(requestUrl).origin;
  } catch {
    return false;
  }
}

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  const headers: Record<string, string> = {
    ...NO_STORE_HEADERS,
    Vary: "Origin",
  };

  if (origin && isAllowedOrigin(origin, request.url)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }

  return headers;
}

export function jsonResponse(
  request: Request,
  body: unknown,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request),
    },
  });
}

export function emptyResponse(request: Request, status: number): Response {
  return new Response(null, {
    status,
    headers: corsHeaders(request),
  });
}

/** Reject POST requests that send a non-empty, disallowed Origin. */
export function rejectDisallowedPostOrigin(request: Request): Response | null {
  const origin = request.headers.get("Origin");
  if (origin && origin.length > 0 && !isAllowedOrigin(origin, request.url)) {
    return jsonResponse(request, { error: "Origin not allowed" }, 403);
  }
  return null;
}

export function getDb(locals: App.Locals): D1Database | undefined {
  return (locals as App.Locals).runtime?.env?.DB;
}

export function getIpSalt(locals: App.Locals): string | undefined {
  return (locals as App.Locals).runtime?.env?.IP_HASH_SALT;
}

export function isUniqueConstraintError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed/i.test(message);
}
