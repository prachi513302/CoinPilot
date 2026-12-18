/**
 * Safely returns a plain JSON object from req.body, or null if missing/invalid.
 */
export function getBodyObject(
  body: unknown
): Record<string, unknown> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }
  return body as Record<string, unknown>;
}

/**
 * Safely reads a single string route parameter (handling Express 5 string | string[]).
 */
export function getParamString(
  raw: string | string[] | undefined
): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}
