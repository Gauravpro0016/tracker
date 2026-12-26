import { Redis as UpstashRedis } from "@upstash/redis";
import Redis from "ioredis";

const globalRedisKey = "__focusdesk_ioredis_client__";
const globalUpstashKey = "__focusdesk_upstash_client__";

interface RestConfig {
  url: string;
  token: string;
}

function getRestConfig(): RestConfig | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.FOCUSDESK_REDIS_KV_REST_API_URL ||
    process.env.KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.FOCUSDESK_REDIS_KV_REST_API_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();

  if (url && token) {
    return { url, token };
  }
  return null;
}

function getRedisUrl(): string {
  return (
    process.env.REDIS_URL ||
    process.env.FOCUSDESK_REDIS_REDIS_URL ||
    process.env.FOCUSDESK_REDIS_KV_URL ||
    ""
  ).trim();
}

export function isRedisConfigured(): boolean {
  return Boolean(getRestConfig() || getRedisUrl());
}

function getIoRedisClient(): Redis | null {
  const redisUrl = getRedisUrl();
  if (!redisUrl) return null;

  const g = globalThis as any;
  if (!g[globalRedisKey]) {
    const client = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      commandTimeout: 1200,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 2) return null;
        return Math.min(times * 200, 1000);
      },
    });
    client.on("error", () => {
      // Fall back gracefully to in-memory cache / MongoDB if Redis is unreachable
    });
    g[globalRedisKey] = client;
  }
  return g[globalRedisKey] as Redis;
}

/** Returns a singleton @upstash/redis REST client when REST env vars are configured. */
export function getUpstashRedisClient(): UpstashRedis | null {
  const cfg = getRestConfig();
  if (!cfg) return null;

  const g = globalThis as any;
  const cached = g[globalUpstashKey] as
    | { key: string; client: UpstashRedis }
    | undefined;
  const configKey = `${cfg.url}|${cfg.token}`;

  if (!cached || cached.key !== configKey) {
    g[globalUpstashKey] = {
      key: configKey,
      client: new UpstashRedis({
        url: cfg.url,
        token: cfg.token,
        cache: "no-store",
        retry: false,
        signal: () => AbortSignal.timeout(1500),
      }),
    };
  }
  return g[globalUpstashKey].client as UpstashRedis;
}

export async function redisGetJson<T>(key: string): Promise<T | null> {
  try {
    const upstash = getUpstashRedisClient();
    if (upstash) {
      const data = await upstash.get<T>(key);
      return data ?? null;
    }

    const client = getIoRedisClient();
    if (client) {
      if (client.status === "wait") {
        await client.connect().catch(() => {});
      }
      if (client.status !== "ready") return null;
      const raw = await client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    }
  } catch {
    // Graceful degradation
  }
  return null;
}

export async function redisSetJson<T>(key: string, value: T, ttlMs: number): Promise<void> {
  if (value === undefined) return;
  const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000));
  try {
    const upstash = getUpstashRedisClient();
    if (upstash) {
      await upstash.set(key, value, { ex: ttlSec });
      return;
    }

    const payload = JSON.stringify(value);
    const client = getIoRedisClient();
    if (client) {
      if (client.status === "wait") {
        await client.connect().catch(() => {});
      }
      if (client.status !== "ready") return;
      await client.set(key, payload, "EX", ttlSec);
    }
  } catch {
    // Graceful degradation
  }
}

export async function redisDeleteKeys(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    const upstash = getUpstashRedisClient();
    if (upstash) {
      await upstash.del(...keys);
      return;
    }

    const client = getIoRedisClient();
    if (client) {
      if (client.status === "wait") {
        await client.connect().catch(() => {});
      }
      if (client.status !== "ready") return;
      await client.del(...keys);
    }
  } catch {
    // Graceful degradation
  }
}

export async function redisDeletePrefix(prefix: string): Promise<void> {
  if (!prefix) return;
  const pattern = `${prefix}*`;

  try {
    const upstash = getUpstashRedisClient();
    if (upstash) {
      let cursor = 0;
      let rounds = 0;
      do {
        const [nextCursor, matched] = await upstash.scan(cursor, {
          match: pattern,
          count: 100,
        });
        cursor = Number(nextCursor) || 0;
        if (matched.length > 0) {
          await upstash.del(...matched);
        }
        rounds++;
      } while (cursor !== 0 && rounds < 10);
      return;
    }

    const client = getIoRedisClient();
    if (client) {
      if (client.status === "wait") {
        await client.connect().catch(() => {});
      }
      if (client.status !== "ready") return;
      let cursor = "0";
      let rounds = 0;
      do {
        const [nextCursor, matched] = await client.scan(cursor, "MATCH", pattern, "COUNT", 100);
        cursor = nextCursor;
        if (matched.length > 0) {
          await client.del(...matched);
        }
        rounds++;
      } while (cursor !== "0" && rounds < 10);
    }
  } catch {
    // Graceful degradation
  }
}
