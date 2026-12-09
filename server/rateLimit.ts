import type { NextFunction, Request, Response } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  name?: string;
  keyPrefix?: string;
  message?: string;
}

interface BucketEntry {
  hits: number[];
}

const store = new Map<string, BucketEntry>();

// Periodic cleanup to keep memory bounded
setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [key, entry] of store.entries()) {
    entry.hits = entry.hits.filter((ts) => ts > cutoff);
    if (entry.hits.length === 0) {
      store.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: RateLimitOptions) {
  const {
    windowMs,
    max,
    name,
    keyPrefix,
    message = 'Too many requests from this IP. Please wait a moment and try again.',
  } = options;
  const resolvedPrefix = keyPrefix || name || 'rate-limit';

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = getClientIp(req);
    const key = `${resolvedPrefix}:${ip}`;
    const entry = store.get(key) || { hits: [] };

    entry.hits = entry.hits.filter((ts) => now - ts < windowMs);
    if (entry.hits.length >= max) {
      const oldest = entry.hits[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `${message} (Retry in ${retryAfterSec}s)`,
        retryAfter: retryAfterSec,
      });
      return;
    }

    entry.hits.push(now);
    store.set(key, entry);
    next();
  };
}
