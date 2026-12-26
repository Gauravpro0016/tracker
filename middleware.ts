import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SCANNER_UA_REGEX =
  /(sqlmap|nikto|nessus|masscan|zgrab|acunetix|havij|wpscan|dirbuster|gobuster|nuclei)/i;

interface EdgeBucket {
  count: number;
  resetAt: number;
}

const EDGE_MAX_BUCKETS = 8000;
const edgeBuckets = new Map<string, EdgeBucket>();

function edgeClientIp(req: NextRequest): string {
  // Prefer proxy-authenticated headers over spoofable first X-Forwarded-For entry
  const trusted =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim();
  if (trusted) return trusted;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

function checkEdgeRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (edgeBuckets.size >= EDGE_MAX_BUCKETS) {
    for (const [k, v] of Array.from(edgeBuckets.entries())) {
      if (v.resetAt <= now) edgeBuckets.delete(k);
      if (edgeBuckets.size < EDGE_MAX_BUCKETS * 0.8) break;
    }
    if (edgeBuckets.size >= EDGE_MAX_BUCKETS) {
      // Evict oldest 20% rather than clearing all active rate-limit counters
      const excess = Math.ceil(EDGE_MAX_BUCKETS * 0.2);
      let dropped = 0;
      for (const k of Array.from(edgeBuckets.keys())) {
        edgeBuckets.delete(k);
        dropped++;
        if (dropped >= excess) break;
      }
    }
  }

  const prev = edgeBuckets.get(key);
  const next: EdgeBucket =
    !prev || prev.resetAt <= now
      ? { count: 1, resetAt: now + windowMs }
      : { count: prev.count + 1, resetAt: prev.resetAt };

  edgeBuckets.set(key, next);
  return {
    allowed: next.count <= limit,
    retryAfter: Math.max(1, Math.ceil((next.resetAt - now) / 1000)),
  };
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = request.headers.get("user-agent") || "";

  // 1. Block known automated vulnerability/exploit scanners
  if (SCANNER_UA_REGEX.test(ua)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  // 2. API edge protections
  if (pathname.startsWith("/api/")) {
    const method = request.method.toUpperCase();
    const ip = edgeClientIp(request);

    // Same-origin CSRF / cross-site bot protection on state-changing requests
    if (
      (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") &&
      !pathname.startsWith("/api/auth/callback")
    ) {
      const origin = request.headers.get("origin");
      const secFetchSite = request.headers.get("sec-fetch-site");
      const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
      if (secFetchSite === "cross-site") {
        return NextResponse.json(
          { error: "Cross-origin state-changing request blocked" },
          { status: 403 }
        );
      }
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            return NextResponse.json(
              { error: "Cross-origin state-changing request blocked" },
              { status: 403 }
            );
          }
        } catch {
          return NextResponse.json({ error: "Invalid Origin header" }, { status: 403 });
        }
      }
    }

    // Payload size ceiling guard (route-specific so chat attachments & backup restores succeed)
    const rawContentLength = request.headers.get("content-length");
    if (rawContentLength !== null && rawContentLength !== "") {
      const contentLength = Number(rawContentLength);
      if (!Number.isFinite(contentLength) || contentLength < 0) {
        return NextResponse.json({ error: "Invalid Content-Length header" }, { status: 400 });
      }
      const isMediaRoute =
        pathname.startsWith("/api/ai/grade") ||
        pathname.startsWith("/api/ai/coach") ||
        pathname.startsWith("/api/upload");
      const isBackupRestoreRoute = pathname.startsWith("/api/backup/restore");
      const isChatMessagesRoute =
        /^\/api\/(groups|messages)\/[^/]+\/messages$/.test(pathname);
      const maxBytes = isMediaRoute
        ? 25 * 1024 * 1024
        : isBackupRestoreRoute
        ? 10 * 1024 * 1024
        : isChatMessagesRoute
        ? 5 * 1024 * 1024
        : 2 * 1024 * 1024;
      if (contentLength > maxBytes) {
        return NextResponse.json(
          { error: "Request payload too large" },
          { status: 413 }
        );
      }
    }

    // Strict burst protection on authentication POST requests (brute-force defense)
    if (pathname.startsWith("/api/auth/") && method === "POST") {
      const authRate = checkEdgeRateLimit(`edge:auth:${ip}`, 30, 60 * 1000);
      if (!authRate.allowed) {
        return NextResponse.json(
          { error: "Too many authentication requests. Please try again shortly." },
          { status: 429, headers: { "Retry-After": String(authRate.retryAfter) } }
        );
      }
    }

    // General API flood protection per IP (supports legitimate multi-user traffic cleanly)
    const apiRate = checkEdgeRateLimit(`edge:api:${ip}`, 180, 60 * 1000);
    if (!apiRate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please slow down." },
        { status: 429, headers: { "Retry-After": String(apiRate.retryAfter) } }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|llms.txt|llms-full.txt|llms-small.txt|\\.well-known|BingSiteAuth\\.xml|opengraph-image|twitter-image).*)",
  ],
};
