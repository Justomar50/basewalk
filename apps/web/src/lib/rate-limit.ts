interface Bucket {
  timestamps: number[];
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const MAX_BUCKETS = 5_000;
const buckets = new Map<string, Bucket>();
let lastPruneAt = Date.now();

function pruneStaleBuckets(now: number): void {
  if (now - lastPruneAt < 60_000) return;
  lastPruneAt = now;
  for (const [key, bucket] of buckets.entries()) {
    const cutoff = now - bucket.windowMs;
    const active = bucket.timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneStaleBuckets(now);

  const cutoff = now - windowMs;
  const bucket = buckets.get(key) ?? { timestamps: [], windowMs };
  bucket.windowMs = windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (!buckets.has(key) && buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) {
      buckets.delete(oldestKey);
    }
  }

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    buckets.delete(key);
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  buckets.delete(key);
  buckets.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

async function checkUpstashRateLimit(
  url: string,
  token: string,
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult | null> {
  const redisKey = `bw:rl:${key}`;
  const baseUrl = url.replace(/\/+$/, "");

  try {
    // Atomic single-roundtrip pipeline: initialize key with TTL if missing, increment, and read PTTL
    const res = await fetch(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["SET", redisKey, "0", "PX", String(windowMs), "NX"],
        ["INCR", redisKey],
        ["PTTL", redisKey],
      ]),
      signal: AbortSignal.timeout(2_000),
    });

    if (!res.ok) return null;

    const payload = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(payload?.[1]?.result ?? 0);
    let pttl = Number(payload?.[2]?.result ?? -1);

    if (!Number.isFinite(count) || count <= 0) {
      return null;
    }

    if (pttl < 0) {
      pttl = windowMs;
    }

    if (count > limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: 0,
    };
  } catch {
    return null;
  }
}

/**
 * Distributed-ready rate limiter:
 * - Uses Upstash Redis REST API automatically when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set.
 * - Falls back seamlessly to a bounded in-memory sliding-window limiter in local dev or if Upstash is unreachable.
 */
export async function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 10 * 60_000
): Promise<RateLimitResult> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    const remote = await checkUpstashRateLimit(
      upstashUrl,
      upstashToken,
      key,
      limit,
      windowMs
    );
    if (remote) return remote;
  }

  return checkMemoryRateLimit(key, limit, windowMs);
}
