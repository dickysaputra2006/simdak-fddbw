import { NextResponse } from "next/server";

export type RateLimitBucket = "upload" | "transition" | "note" | "auth" | "admin" | "search";

export interface RateLimitPolicy {
  windowMs: number;
  maxRequests: number;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitBucket, RateLimitPolicy> = {
  upload: { windowMs: 60_000, maxRequests: 15 },
  transition: { windowMs: 60_000, maxRequests: 25 },
  note: { windowMs: 60_000, maxRequests: 30 },
  auth: { windowMs: 60_000, maxRequests: 15 },
  admin: { windowMs: 60_000, maxRequests: 20 },
  search: { windowMs: 60_000, maxRequests: 60 },
};

export interface RateLimitDecision {
  allowed: boolean;
  bucket: RateLimitBucket;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  check(
    bucket: RateLimitBucket,
    actorKey: string,
    nowMs: number = Date.now(),
    policyOverride?: RateLimitPolicy,
  ): RateLimitDecision {
    const policy = policyOverride ?? RATE_LIMIT_POLICIES[bucket];
    const compositeKey = `${bucket}:${actorKey || "anonymous"}`;
    const windowStart = nowMs - policy.windowMs;

    const existing = this.hits.get(compositeKey) ?? [];
    const activeTimestamps = existing.filter((ts) => ts > windowStart);

    if (activeTimestamps.length >= policy.maxRequests) {
      const oldestInWindow = activeTimestamps[0] ?? nowMs;
      const resetAtMs = oldestInWindow + policy.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
      this.hits.set(compositeKey, activeTimestamps);
      return {
        allowed: false,
        bucket,
        limit: policy.maxRequests,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds,
      };
    }

    activeTimestamps.push(nowMs);
    this.hits.set(compositeKey, activeTimestamps);

    const oldestInWindow = activeTimestamps[0] ?? nowMs;
    const resetAtMs = oldestInWindow + policy.windowMs;
    const remaining = Math.max(0, policy.maxRequests - activeTimestamps.length);

    return {
      allowed: true,
      bucket,
      limit: policy.maxRequests,
      remaining,
      resetAtMs,
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.hits.clear();
  }
}

const globalForRateLimiter = globalThis as unknown as {
  simdakRateLimiter?: SlidingWindowRateLimiter;
};

export function getGlobalRateLimiter(): SlidingWindowRateLimiter {
  if (!globalForRateLimiter.simdakRateLimiter) {
    globalForRateLimiter.simdakRateLimiter = new SlidingWindowRateLimiter();
  }
  return globalForRateLimiter.simdakRateLimiter;
}

export function resetAllRateLimiters(): void {
  getGlobalRateLimiter().reset();
}

export function extractClientRateLimitKey(request: Request, userId?: string): string {
  if (userId && userId.trim().length > 0) {
    return `usr:${userId.trim()}`;
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return `ip:${firstIp}`;
    }
  }
  return "ip:local";
}

export function buildRateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(Math.ceil(decision.resetAtMs / 1000)),
  };
  if (!decision.allowed) {
    headers["Retry-After"] = String(decision.retryAfterSeconds);
  }
  return headers;
}

export function enforceRateLimitResponse(
  request: Request,
  bucket: RateLimitBucket,
  userId?: string,
): NextResponse | null {
  const key = extractClientRateLimitKey(request, userId);
  const decision = getGlobalRateLimiter().check(bucket, key);
  if (decision.allowed) {
    return null;
  }

  return NextResponse.json(
    {
      error: `Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu ${decision.retryAfterSeconds} detik sebelum mencoba kembali.`,
      retryAfterSeconds: decision.retryAfterSeconds,
    },
    {
      status: 429,
      headers: buildRateLimitHeaders(decision),
    },
  );
}
