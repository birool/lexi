
type RateLimitEntry = {
  n: number;
  reset: number;
};

const hits = new Map<string, RateLimitEntry>();

let lastCleanup = 0;

const CLEANUP_INTERVAL = 60_000;

export function rateLimit(
  key: string,
  limit: number,
  windowMs = 60_000
): boolean {
  const now = Date.now();

  // Remove expired entries periodically.
  if (now - lastCleanup >= CLEANUP_INTERVAL) {
    for (const [k, entry] of hits) {
      if (entry.reset <= now) {
        hits.delete(k);
      }
    }

    lastCleanup = now;
  }

  if (limit <= 0) return false;

  const entry = hits.get(key);

  if (!entry || entry.reset <= now) {
    hits.set(key, {
      n: 1,
      reset: now + windowMs,
    });

    return true;
  }

  if (entry.n >= limit) {
    return false;
  }

  entry.n += 1;
  return true;
}
