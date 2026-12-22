const BASE = "http://next.invalid";

/** The `next` param of /login: a path on this site, or "/" when it's missing or points elsewhere. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/";
  try {
    // Parsed the way a browser would, so "//evil.com" and "/\\evil.com" don't pass
    const url = new URL(next, BASE);
    return url.origin === BASE ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
