/** Normalize Astro BASE_URL so joins never produce double slashes. */
export function appBaseUrl(baseUrl: string = import.meta.env.BASE_URL): string {
  if (!baseUrl || baseUrl === "/") return "/";
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}

export function withBase(path: string, baseUrl?: string): string {
  const base = appBaseUrl(baseUrl);
  const trimmed = path.replace(/^\/+/, "");
  return `${base}${trimmed}`;
}
