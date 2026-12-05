'use strict';

/**
 * High-performance in-memory + sessionStorage SWR client cache with promise deduplication.
 * Prevents redundant HTTP waterfall calls across components and provides instant (0ms) warm page switches.
 */
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<any>>();
const inFlightRequests = new Map<string, Promise<any>>();
const SESSION_PREFIX = '180_swr_';

export function getCachedSync<T>(key: string, maxAgeMs: number = 300_000): T | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.timestamp < maxAgeMs) {
    return mem.data as T;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(`${SESSION_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        if (parsed && Date.now() - parsed.timestamp < maxAgeMs) {
          memoryCache.set(key, parsed);
          return parsed.data;
        }
      }
    } catch (_) {}
  }
  return null;
}

export function setCachedSync<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = { data, timestamp: Date.now() };
  memoryCache.set(key, entry);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(`${SESSION_PREFIX}${key}`, JSON.stringify(entry));
    } catch (_) {}
  }
}

/**
 * Fetches data with in-memory + sessionStorage caching and in-flight promise deduplication.
 */
export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs: number = 60000
): Promise<T> {
  const cached = getCachedSync<T>(key, ttlMs);
  if (cached !== null) {
    return cached;
  }

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key)! as Promise<T>;
  }

  const requestPromise = (async () => {
    try {
      const data = await fetcher();
      if (data !== null && data !== undefined) {
        setCachedSync(key, data);
      }
      return data;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}

/**
 * Invalidates a specific cache key or all keys matching a prefix.
 */
export function invalidateCache(keyOrPrefix?: string): void {
  if (!keyOrPrefix) {
    memoryCache.clear();
    if (typeof window !== 'undefined') {
      try {
        for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith(SESSION_PREFIX)) {
            window.sessionStorage.removeItem(k);
          }
        }
      } catch (_) {}
    }
    return;
  }
  for (const k of memoryCache.keys()) {
    if (k === keyOrPrefix || k.startsWith(keyOrPrefix)) {
      memoryCache.delete(k);
    }
  }
  if (typeof window !== 'undefined') {
    try {
      for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(`${SESSION_PREFIX}${keyOrPrefix}`)) {
          window.sessionStorage.removeItem(k);
        }
      }
    } catch (_) {}
  }
}
