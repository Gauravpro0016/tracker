import { NextRequest, NextResponse } from "next/server";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 10000;
const globalKey = "__focusdesk_rate_limit_store__";

function getStore(): Map<string, BucketEntry> {
  const g = globalThis as any;
  if (!g[globalKey]) {
    g[globalKey] = new Map<string, BucketEntry>();
  }
  return g[globalKey] as Map<string, BucketEntry>;
}

function pruneStore(store: Map<string, BucketEntry>, now: number) {
  if (store.size < MAX_BUCKETS) return;
  for (const [k, v] of Array.from(store.entries())) {
    if (v.resetAt <= now) {
      store.delete(k);
    }
    if (store.size < MAX_BUCKETS * 0.8) break;
  }
  // If still full under heavy flood, evict oldest entries (FIFO)
  if (store.size >= MAX_BUCKETS) {
    const excess = store.size - Math.floor(MAX_BUCKETS * 0.8);
    let removed = 0;
    for (const k of Array.from(store.keys())) {
      store.delete(k);
      removed++;
      if (removed >= excess) break;
    }
  }
}

export function getClientIp(req: Request | NextRequest): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const vercelIp = req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

export interface RateLimitConfig {
  keyPrefix: string;
  limit: number;
  windowMs: number;
  identifier?: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSec: number;
  headers: Record<string, string>;
}

export function enforceRateLimit(
  req: Request | NextRequest,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const store = getStore();
  pruneStore(store, now);

  const clientKey = config.identifier || getClientIp(req);
  const bucketKey = `${config.keyPrefix}:${clientKey}`;
  const existing = store.get(bucketKey);

  let entry: BucketEntry;
  if (!existing || existing.resetAt <= now) {
    entry = { count: 1, resetAt: now + config.windowMs };
  } else {
    entry = { count: existing.count + 1, resetAt: existing.resetAt };
  }

  store.set(bucketKey, entry);

  const allowed = entry.count <= config.limit;
  const remaining = Math.max(0, config.limit - entry.count);
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(config.limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.ceil(entry.resetAt / 1000)),
  };
  if (!allowed) {
    headers["Retry-After"] = String(retryAfterSec);
  }

  return {
    allowed,
    limit: config.limit,
    remaining,
    resetAt: entry.resetAt,
    retryAfterSec,
    headers,
  };
}

export function rateLimitResponse(
  result: RateLimitResult,
  message = "Too many requests. Please slow down and try again shortly."
) {
  return NextResponse.json(
    {
      error: message,
      retryAfterSeconds: result.retryAfterSec,
    },
    {
      status: 429,
      headers: result.headers,
    }
  );
}

/**
 * Checks hidden honeypot fields that human users leave blank while bots auto-fill.
 */
export function isHoneypotTriggered(body: any): boolean {
  if (!body || typeof body !== "object") return false;
  const trapKeys = ["website", "companyUrl", "_hp", "faxNumber"];
  return trapKeys.some((k) => typeof body[k] === "string" && body[k].trim().length > 0);
}
