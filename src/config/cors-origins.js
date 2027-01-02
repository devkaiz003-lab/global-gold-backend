/**
 * Convert user-entered frontend URLs into the exact origins used by CORS.
 * Paths, query strings, fragments and trailing slashes do not belong to an
 * Origin header, so they are safely discarded after validating HTTP(S).
 */
export function normalizeCorsOrigins(raw = '') {
  if (typeof raw !== 'string') {
    throw new TypeError('CORS_ORIGINS must be a comma-separated string');
  }

  const entries = raw.split(',').map(value => value.trim()).filter(Boolean);
  const origins = [];

  for (const entry of entries) {
    let url;
    try {
      url = new URL(entry);
    } catch {
      throw new Error('CORS_ORIGINS entries must be valid absolute HTTP(S) URLs');
    }

    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.origin === 'null') {
      throw new Error('CORS_ORIGINS entries must use HTTP(S) and must not contain credentials');
    }

    origins.push(url.origin);
  }

  return [...new Set(origins)].join(',');
}
