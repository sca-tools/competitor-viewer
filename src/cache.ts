/** In-memory cache for data that changes slowly (competitor lists, registrations, WCIF, finished rounds). */
export const CACHE_TTL = 10 * 60 * 1000;

export interface CacheOptions {
  /**
   * Only reuse a value loaded after this time (ms since epoch). Date.now() loads again
   * (a round that is still running); the moment a round was seen finished skips copies from before.
   */
  newerThan?: number;
}

/**
 * Wraps a loader with a per-key cache. A value is reused for CACHE_TTL; when loading fails,
 * the last value is served however old it is, and the error is thrown only if there is none.
 */
export function cached<K, V>(load: (key: K) => Promise<V>): (key: K, options?: CacheOptions) => Promise<V> {
  const entries = new Map<K, { at: number; value: V }>();
  return async (key, { newerThan = 0 } = {}) => {
    const hit = entries.get(key);
    // Strictly after: a copy loaded in the same millisecond may predate whatever `newerThan` marks.
    if (hit && hit.at > newerThan && Date.now() - hit.at < CACHE_TTL) return hit.value;
    try {
      const value = await load(key);
      entries.set(key, { at: Date.now(), value });
      return value;
    } catch (e) {
      if (hit) return hit.value;
      throw e;
    }
  };
}
