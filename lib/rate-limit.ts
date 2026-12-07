import { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS } from "./config";

type Bucket = { count: number; resetAt: number };

const g = globalThis as typeof globalThis & { __ortRate?: Map<string, Bucket> };
g.__ortRate ??= new Map();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export type RateResult = { ok: true } | { ok: false; retryAfterSec: number };

export function checkRateLimit(request: Request): RateResult {
  const now = Date.now();
  const key = clientKey(request);
  const buckets = g.__ortRate!;
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { ok: true };
  }
  if (current.count >= RATE_LIMIT_MAX) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { ok: true };
}
