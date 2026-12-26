import { AppError } from '../utils/AppError.js';

/**
 * Create an in-memory fixed-window rate limiter middleware.
 * @param {{ windowMs?: number, max?: number, message?: string, keyGenerator?: (req: import('express').Request) => string }} [options]
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 10,
  message = 'Too many requests. Please try again later.',
  keyGenerator = (req) => req.user?.id || req.ip || 'anonymous',
} = {}) {
  const buckets = new Map();

  return function rateLimiter(req, res, next) {
    const now = Date.now();
    const key = String(keyGenerator(req));

    // Prune expired buckets when map grows to avoid unbounded memory usage.
    if (buckets.size > 1000) {
      for (const [entryKey, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(entryKey);
        }
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    const remaining = Math.max(0, max - bucket.count);
    const resetSeconds = Math.ceil((bucket.resetAt - now) / 1000);

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      return next(new AppError(429, message));
    }

    return next();
  };
}
