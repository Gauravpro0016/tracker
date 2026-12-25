interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 400;
const globalCacheKey = "__focusdesk_server_cache__";

function getCacheMap(): Map<string, CacheEntry<any>> {
  const g = globalThis as any;
  if (!g[globalCacheKey]) {
    g[globalCacheKey] = new Map<string, CacheEntry<any>>();
  }
  return g[globalCacheKey] as Map<string, CacheEntry<any>>;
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
}
