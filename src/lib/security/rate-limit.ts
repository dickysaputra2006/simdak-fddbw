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

interface HitBucketEntry {
  timestamps: number[];
  windowMs: number;
}

const SWEEP_INTERVAL_MS = 60_000;
const SWEEP_SIZE_THRESHOLD = 64;

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, HitBucketEntry>();
  private lastSweepMs = 0;

  get size(): number {
    return this.hits.size;
  }

  sweepExpired(nowMs: number = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.hits.entries()) {
      const windowStart = nowMs - entry.windowMs;
      const active = entry.timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        this.hits.delete(key);
        removed += 1;
      } else if (active.length !== entry.timestamps.length) {
        entry.timestamps = active;
      }
    }
    this.lastSweepMs = nowMs;
    return removed;
  }

  check(
    bucket: RateLimitBucket,
    actorKey: string,
    nowMs: number = Date.now(),
    policyOverride?: RateLimitPolicy,
  ): RateLimitDecision {
    const policy = policyOverride ?? RATE_LIMIT_POLICIES[bucket];
    if (this.hits.size >= SWEEP_SIZE_THRESHOLD || nowMs - this.lastSweepMs >= SWEEP_INTERVAL_MS) {
      this.sweepExpired(nowMs);
    }

    const compositeKey = `${bucket}:${actorKey || "anonymous"}`;
    const windowStart = nowMs - policy.windowMs;

    const existing = this.hits.get(compositeKey)?.timestamps ?? [];
    const activeTimestamps = existing.filter((ts) => ts > windowStart);

    if (activeTimestamps.length >= policy.maxRequests) {
      const oldestInWindow = activeTimestamps[0] ?? nowMs;
      const resetAtMs = oldestInWindow + policy.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
      this.hits.set(compositeKey, { timestamps: activeTimestamps, windowMs: policy.windowMs });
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
    this.hits.set(compositeKey, { timestamps: activeTimestamps, windowMs: policy.windowMs });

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
    this.lastSweepMs = 0;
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

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_REGEX = /^[0-9a-fA-F:]+$/;

function sanitizeIpToken(rawToken: string | null | undefined): string | null {
  if (!rawToken) {
    return null;
  }
  const trimmed = rawToken.trim();
  if (!trimmed || trimmed.length > 64) {
    return null;
  }

  // Tangani bentuk [::1]:port atau 1.2.3.4:port
  let candidate = trimmed;
  if (candidate.startsWith("[")) {
    const closeIdx = candidate.indexOf("]");
    if (closeIdx <= 1) {
      return null;
    }
    candidate = candidate.slice(1, closeIdx);
  } else if (candidate.includes(".") && candidate.includes(":")) {
    candidate = candidate.slice(0, candidate.lastIndexOf(":"));
  }

  if (IPV4_REGEX.test(candidate)) {
    return candidate;
  }
  if (candidate.includes(":") && IPV6_REGEX.test(candidate) && candidate.length <= 45) {
    return candidate.toLowerCase();
  }
  return null;
}

export function extractClientRateLimitKey(request: Request, userId?: string): string {
  if (userId && userId.trim().length > 0) {
    return `usr:${userId.trim()}`;
  }
  // Utamakan x-real-ip dari reverse proxy (mis. Nginx $remote_addr), lalu fallback ke x-forwarded-for yang tervalidasi.
  const realIpHeader = request.headers.get("x-real-ip");
  const validRealIp = sanitizeIpToken(realIpHeader);
  if (validRealIp) {
    return `ip:${validRealIp}`;
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const tokens = forwardedFor.split(",");
    for (const token of tokens) {
      const validIp = sanitizeIpToken(token);
      if (validIp) {
        return `ip:${validIp}`;
      }
    }
    return "ip:unknown";
  }

  if (realIpHeader) {
    return "ip:unknown";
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
