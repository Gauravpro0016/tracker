import {
  redisGetJson,
  redisSetJson,
  redisDeleteKeys,
  redisDeletePrefix,
} from "@/lib/redis";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 500;
const CACHE_NAMESPACE = "fd:v1:";
const globalCacheKey = "__focusdesk_server_cache__";
const globalInflightKey = "__focusdesk_inflight_cache__";

function getCacheMap(): Map<string, CacheEntry<any>> {
  const g = globalThis as any;
  if (!g[globalCacheKey]) {
    g[globalCacheKey] = new Map<string, CacheEntry<any>>();
  }
  return g[globalCacheKey] as Map<string, CacheEntry<any>>;
}

function getInflightMap(): Map<string, Promise<any>> {
  const g = globalThis as any;
  if (!g[globalInflightKey]) {
    g[globalInflightKey] = new Map<string, Promise<any>>();
  }
  return g[globalInflightKey] as Map<string, Promise<any>>;
}

function namespaced(key: string): string {
  return `${CACHE_NAMESPACE}${key}`;
}

export function getCachedValue<T>(key: string): T | null {
  const cache = getCacheMap();
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedValue<T>(key: string, value: T, ttlMs: number): void {
  const cache = getCacheMap();
  const now = Date.now();
  if (cache.size >= MAX_CACHE_ENTRIES) {
    for (const [k, v] of Array.from(cache.entries())) {
      if (v.expiresAt <= now) cache.delete(k);
      if (cache.size < MAX_CACHE_ENTRIES * 0.8) break;
    }
    if (cache.size >= MAX_CACHE_ENTRIES) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }
  }
  cache.set(key, { value, expiresAt: now + ttlMs });
}

export function invalidateCachePrefix(prefix: string): void {
  const cache = getCacheMap();
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
  void redisDeletePrefix(namespaced(prefix));
}

export async function getCachedAsync<T>(key: string): Promise<T | null> {
  const l1 = getCachedValue<T>(key);
  if (l1 !== null) return l1;

  const l2 = await redisGetJson<T>(namespaced(key));
  if (l2 !== null) {
    // Keep L1 brief (max 10s) so multi-instance Redis invalidations stay fresh
    setCachedValue(key, l2, 10 * 1000);
    return l2;
  }
  return null;
}

export async function setCachedAsync<T>(
  key: string,
  value: T,
  ttlMs: number
): Promise<void> {
  setCachedValue(key, value, Math.min(ttlMs, 15 * 1000));
  await redisSetJson(namespaced(key), value, ttlMs);
}

/**
 * Two-tier cache (L1 Memory + L2 Redis) with thundering-herd request deduplication.
 */
export async function getOrSetCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; cacheHit: "l1" | "redis" | "miss" }> {
  const l1 = getCachedValue<T>(key);
  if (l1 !== null) {
    return { data: l1, cacheHit: "l1" };
  }

  const inflight = getInflightMap();
  const existingPromise = inflight.get(key);
  if (existingPromise) {
    const data = (await existingPromise) as T;
    return { data, cacheHit: "l1" };
  }

  const work = (async () => {
    const l2 = await redisGetJson<T>(namespaced(key));
    if (l2 !== null) {
      setCachedValue(key, l2, Math.min(ttlMs, 10 * 1000));
      return { data: l2, hit: "redis" as const };
    }

    const fresh = await fetcher();
    if (fresh !== null && fresh !== undefined) {
      setCachedValue(key, fresh, Math.min(ttlMs, 15 * 1000));
      await redisSetJson(namespaced(key), fresh, ttlMs);
    }
    return { data: fresh, hit: "miss" as const };
  })();

  inflight.set(key, work.then((r) => r.data));
  try {
    const res = await work;
    return { data: res.data, cacheHit: res.hit };
  } finally {
    inflight.delete(key);
  }
}

export async function invalidateCachePrefixAsync(prefix: string): Promise<void> {
  const cache = getCacheMap();
  for (const key of Array.from(cache.keys())) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
  await redisDeletePrefix(namespaced(prefix));
}

export async function invalidateCacheKeysAsync(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const cache = getCacheMap();
  for (const k of keys) {
    cache.delete(k);
  }
  await redisDeleteKeys(keys.map(namespaced));
}
