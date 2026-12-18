const DEFAULT_FRONTEND_ORIGIN = "http://localhost:5173";

/**
 * Resolves allowed CORS origins from FRONTEND_URL (supports comma-separated values).
 */
export function getAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL?.trim();
  if (!raw) {
    return [DEFAULT_FRONTEND_ORIGIN];
  }

  const origins = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return origins.length > 0 ? origins : [DEFAULT_FRONTEND_ORIGIN];
}

export function getCorsOriginOption(): string | string[] {
  const origins = getAllowedOrigins();
  return origins.length === 1 ? origins[0] : origins;
}
