import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS } from "./config";

type Bucket = { count: number; resetAt: number };

const g = globalThis as typeof globalThis & { __ortRate?: Map<string, Bucket> };
g.__ortRate ??= new Map();

export type RateResult = { ok: true } | { ok: false; retryAfterSec: number };

export function checkRateLimit(bucket: string, max = RATE_LIMIT_MAX): RateResult {
  const now = Date.now();
  const buckets = g.__ortRate!;
  const current = buckets.get(bucket);
  if (!current || current.resetAt <= now) {
    buckets.set(bucket, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { ok: true };
  }
  if (current.count >= max) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { ok: true };
}
